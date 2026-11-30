import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  CashCloseDto,
  CashMoveDto,
  CashOpenDto,
  SessionUser,
} from '@nodedr-restaurant/types';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { round2 } from './cormier-pos.totals';

export const CASH_REGISTER = 'Caisse 1';
const CASH_METHODS = ['Cash HTG', 'Cash USD', 'Rendu monnaie'];
type Db = Prisma.TransactionClient | PrismaService;

const hm = (d: Date) =>
  d.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Port-au-Prince',
  });

// Cormier RMS — cash register (étape 3a). One session per register: opened
// with a float in HTG and USD by someone holding cash.manage, assigned to a
// cashier; cash payments, cash in / out and the count at closing are kept per
// currency. A count that differs from the expected cash needs a reason and a
// cash.manage holder (Z report).
@Injectable()
export class CormierCashService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  open(branchId: string, db: Db = this.prisma) {
    return db.cormierCashSession.findFirst({
      where: { branchId, register: CASH_REGISTER, closedAt: null },
      include: { movements: { orderBy: { createdAt: 'asc' } } },
    });
  }

  private canRun(user: SessionUser, s: { cashierId: string }) {
    return s.cashierId === user.id || user.permissions.includes('cash.manage');
  }

  /** Expected cash per currency and totals per payment method (X report). */
  async summary(sessionId: string, db: Db = this.prisma) {
    const s = await db.cormierCashSession.findUniqueOrThrow({
      where: { id: sessionId },
      include: { movements: true, payments: true },
    });
    const cash = { HTG: Number(s.floatHtg), USD: Number(s.floatUsd) };
    for (const p of s.payments)
      if (CASH_METHODS.includes(p.method))
        cash[p.currency as 'HTG' | 'USD'] += Number(p.amount);
    for (const m of s.movements)
      if ((m.kind === 'in' || m.kind === 'out') && m.currency && m.amount)
        cash[m.currency as 'HTG' | 'USD'] +=
          (m.kind === 'in' ? 1 : -1) * Number(m.amount);
    // Payments received on credit accounts (créances, prepaid deposits) in this session.
    const collected = await db.cormierAccountEntry.findMany({
      where: { cashSessionId: sessionId, kind: 'pay' },
    });
    for (const e of collected)
      if (e.method && CASH_METHODS.includes(e.method) && e.currency)
        cash[e.currency as 'HTG' | 'USD'] += Number(e.amount ?? e.amountHtg);
    const byMethod: Record<
      string,
      { cur: string; amt: number; htg: number; n: number }
    > = {};
    for (const p of s.payments) {
      const k = `${p.method}|${p.currency}`;
      const row = (byMethod[k] ??= { cur: p.currency, amt: 0, htg: 0, n: 0 });
      row.amt = round2(row.amt + Number(p.amount));
      row.htg = round2(row.htg + Number(p.amountHtg));
      row.n += 1;
    }
    // Cash refunds (credit notes) paid out of this register.
    const refunds = await db.cormierRefund.findMany({
      where: { cashSessionId: sessionId },
    });
    for (const r of refunds) {
      cash.HTG -= Number(r.amountHtg);
      const row = (byMethod['Remboursement · Cash HTG|HTG'] ??= {
        cur: 'HTG',
        amt: 0,
        htg: 0,
        n: 0,
      });
      row.amt = round2(row.amt - Number(r.amountHtg));
      row.htg = round2(row.htg - Number(r.amountHtg));
      row.n += 1;
    }
    for (const e of collected) {
      const k = `Créance · ${e.method}|${e.currency ?? 'HTG'}`;
      const row = (byMethod[k] ??= {
        cur: e.currency ?? 'HTG',
        amt: 0,
        htg: 0,
        n: 0,
      });
      row.amt = round2(row.amt + Number(e.amount ?? e.amountHtg));
      row.htg = round2(row.htg + Number(e.amountHtg));
      row.n += 1;
    }
    return {
      expected: { HTG: round2(cash.HTG), USD: round2(cash.USD) },
      byMethod: Object.entries(byMethod).map(([k, v]) => ({
        method: k.split('|')[0],
        ...v,
      })),
      salesHtg: round2(s.payments.reduce((x, p) => x + Number(p.amountHtg), 0)),
      collectedHtg: round2(
        collected.reduce((x, e) => x + Number(e.amountHtg), 0),
      ),
    };
  }

  async openOrAssign(user: SessionUser, branchId: string, dto: CashOpenDto) {
    if (!user.permissions.includes('cash.manage'))
      throw new ForbiddenException(
        'A floor manager or the direction opens the register',
      );
    const cashier = await this.prisma.user.findFirst({
      where: {
        id: dto.cashierId,
        isActive: true,
        branches: { some: { branchId } },
      },
      select: { id: true, name: true },
    });
    if (!cashier)
      throw new BadRequestException('Unknown cashier for this branch');
    const cur = await this.open(branchId);
    if (cur) {
      if (cur.cashierId === cashier.id)
        return { id: cur.id, reassigned: false };
      await this.prisma.$transaction([
        this.prisma.cormierCashSession.update({
          where: { id: cur.id },
          data: { cashierId: cashier.id },
        }),
        this.prisma.cormierCashMovement.create({
          data: {
            sessionId: cur.id,
            kind: 'reassign',
            reason: `→ ${cashier.name}`,
            byId: user.id,
          },
        }),
      ]);
      await this.audit.record({
        userId: user.id,
        action: 'cormier.cash_reassigned',
        entity: 'CormierCashSession',
        entityId: cur.id,
        metadata: { before: cur.cashierId, after: cashier.id },
      });
      return { id: cur.id, reassigned: true };
    }
    try {
      const s = await this.prisma.cormierCashSession.create({
        data: {
          branchId,
          register: CASH_REGISTER,
          cashierId: cashier.id,
          openedById: user.id,
          floatHtg: dto.floatHtg,
          floatUsd: dto.floatUsd,
        },
      });
      await this.audit.record({
        userId: user.id,
        action: 'cormier.cash_opened',
        entity: 'CormierCashSession',
        entityId: s.id,
        metadata: {
          cashierId: cashier.id,
          floatHtg: dto.floatHtg,
          floatUsd: dto.floatUsd,
        },
      });
      return { id: s.id, reassigned: false };
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      )
        throw new ConflictException(
          'The register was just opened by someone else',
        );
      throw e;
    }
  }

  async move(user: SessionUser, branchId: string, dto: CashMoveDto) {
    const s = await this.open(branchId);
    if (!s)
      throw new ConflictException({
        code: 'CASH_CLOSED',
        message: 'The register is closed',
      });
    if (!this.canRun(user, s))
      throw new ForbiddenException('Only the assigned cashier or a manager');
    const m = await this.prisma.cormierCashMovement.create({
      data: {
        sessionId: s.id,
        kind: dto.kind,
        currency: dto.kind === 'nosale' ? null : dto.currency,
        amount: dto.kind === 'nosale' ? null : dto.amount,
        reason: dto.reason,
        byId: user.id,
      },
    });
    await this.audit.record({
      userId: user.id,
      action:
        dto.kind === 'nosale'
          ? 'cormier.cash_drawer_opened'
          : `cormier.cash_${dto.kind}`,
      entity: 'CormierCashSession',
      entityId: s.id,
      metadata: {
        movementId: m.id,
        currency: dto.currency,
        amount: dto.amount,
        reason: dto.reason,
      },
    });
    return { ok: true };
  }

  async close(user: SessionUser, branchId: string, dto: CashCloseDto) {
    const s = await this.open(branchId);
    if (!s)
      throw new ConflictException({
        code: 'CASH_CLOSED',
        message: 'The register is already closed',
      });
    if (!this.canRun(user, s))
      throw new ForbiddenException('Only the assigned cashier or a manager');
    const sum = await this.summary(s.id);
    const vHtg = round2(dto.countedHtg - sum.expected.HTG);
    const vUsd = round2(dto.countedUsd - sum.expected.USD);
    const variance = Math.abs(vHtg) >= 0.5 || Math.abs(vUsd) >= 0.01;
    if (variance && !dto.reason?.trim())
      throw new BadRequestException({
        code: 'CASH_VARIANCE_REASON',
        message: 'A reason is required for a variance',
      });
    if (variance && !user.permissions.includes('cash.manage'))
      throw new ForbiddenException({
        code: 'CASH_VARIANCE_APPROVAL',
        message: 'A variance must be validated by a manager',
      });
    await this.prisma.cormierCashSession.update({
      where: { id: s.id },
      data: {
        closedAt: new Date(),
        closedById: user.id,
        expectedHtg: sum.expected.HTG,
        expectedUsd: sum.expected.USD,
        countedHtg: dto.countedHtg,
        countedUsd: dto.countedUsd,
        varianceReason: variance ? dto.reason : null,
        approvedById: variance ? user.id : null,
      },
    });
    await this.audit.record({
      userId: user.id,
      action: 'cormier.cash_closed',
      entity: 'CormierCashSession',
      entityId: s.id,
      metadata: {
        expected: sum.expected,
        counted: { HTG: dto.countedHtg, USD: dto.countedUsd },
        variance: { HTG: vHtg, USD: vUsd },
        reason: variance ? dto.reason : undefined,
      },
    });
    return {
      z: {
        ...sum,
        counted: { HTG: dto.countedHtg, USD: dto.countedUsd },
        variance: { HTG: vHtg, USD: vUsd },
      },
    };
  }

  /** State for the V15.7 interface (CASH object and the session's payment log). */
  async view(branchId: string) {
    const s = await this.open(branchId);
    if (!s)
      return {
        cash: {
          open: false,
          by: '',
          at: '',
          float: { HTG: 0, USD: 0 },
          moves: [],
        },
        paylog: [],
      };
    const [users, payments] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: [s.cashierId, ...s.movements.map((m) => m.byId)] } },
        select: { id: true, name: true },
      }),
      this.prisma.cormierPayment.findMany({
        where: { cashSessionId: s.id },
        orderBy: { createdAt: 'asc' },
        include: {
          order: {
            select: { customer: { select: { name: true } }, guestName: true },
          },
        },
      }),
    ]);
    const collected = await this.prisma.cormierAccountEntry.findMany({
      where: { cashSessionId: s.id, kind: 'pay' },
      orderBy: { createdAt: 'asc' },
    });
    const refunds = await this.prisma.cormierRefund.findMany({
      where: { cashSessionId: s.id },
      orderBy: { createdAt: 'asc' },
    });
    const acctNames = new Map(
      (
        await this.prisma.customer.findMany({
          where: {
            id: { in: [...new Set(collected.map((e) => e.customerId))] },
          },
          select: { id: true, name: true },
        })
      ).map((c) => [c.id, c.name ?? '']),
    );
    const payers = await this.prisma.user.findMany({
      where: {
        id: {
          in: [
            ...new Set([
              ...payments.map((p) => p.createdById),
              ...collected.map((e) => e.byId),
            ]),
          ],
        },
      },
      select: { id: true, name: true },
    });
    const name = new Map([...users, ...payers].map((u) => [u.id, u.name]));
    return {
      cash: {
        id: s.id,
        open: true,
        cashierId: s.cashierId,
        by: name.get(s.cashierId) ?? '',
        at: hm(s.openedAt),
        float: { HTG: Number(s.floatHtg), USD: Number(s.floatUsd) },
        moves: s.movements
          .filter((m) => m.kind === 'in' || m.kind === 'out')
          .map((m) => ({
            t: hm(m.createdAt),
            cur: m.currency,
            amt: (m.kind === 'in' ? 1 : -1) * Number(m.amount),
            why: m.reason,
            by: name.get(m.byId) ?? '',
          })),
      },
      paylog: [
        ...payments.map((p) => ({
          t: hm(p.createdAt),
          c: p.order.customer?.name ?? p.order.guestName ?? '',
          m: p.method,
          cur: p.currency,
          amt: Number(p.amount),
          htg: Number(p.amountHtg),
          by: name.get(p.createdById) ?? '',
        })),
        ...refunds.map((r) => ({
          t: hm(r.createdAt),
          c: r.invoiceNo,
          m: 'Remboursement · Cash HTG',
          cur: 'HTG',
          amt: -Number(r.amountHtg),
          htg: -Number(r.amountHtg),
          by: name.get(r.requestedById) ?? '',
          ref: r.creditNoteNo,
        })),
        ...collected.map((e) => ({
          t: hm(e.createdAt),
          c: acctNames.get(e.customerId) ?? '',
          m: e.method ?? '',
          cur: e.currency ?? 'HTG',
          amt: Number(e.amount ?? e.amountHtg),
          htg: Number(e.amountHtg),
          by: name.get(e.byId) ?? '',
          ref: `Créance · ${e.ref}`,
        })),
      ],
    };
  }
}
