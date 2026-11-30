import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  AccountPaymentDto,
  CreditAccountDto,
  SessionUser,
} from '@nodedr-restaurant/types';
import { AuditService } from '../../audit/audit.service';
import { writeIdDoc } from './id-doc';
import { PrismaService } from '../../prisma/prisma.service';
import { CormierCashService } from './cormier-cash.service';
import { round2 } from './cormier-pos.totals';

type Db = Prisma.TransactionClient | PrismaService;
const DAY = 86_400_000;
const PREFIX: Record<string, string> = {
  entreprise: 'CO',
  prepaid: 'PP',
  jbs: 'JBS',
  employe: 'EM',
  credit: 'CR',
};

export type AccountState = {
  bal: number;
  oldestDays: number;
  status: 'À jour' | 'En retard' | 'Bloqué' | 'Suspendu';
};

// Cormier RMS — credit and prepaid accounts (étape 3b). A fiche can be put on
// a company / personal / JBS / employee account, or paid from a prepaid
// account; the ledger keeps every charge and payment in HTG. An account that
// is suspended refuses charges; one that is blocked (oldest unpaid > 30 days)
// or over its limit needs credit.manage. JBS courtesies follow the normal tax
// rules: TCA is removed only case by case (D-004, D-018).
@Injectable()
export class CormierCreditService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly cash: CormierCashService,
  ) {}

  private async usdRate(branchId: string) {
    const last = await this.prisma.cormierExchangeRate.findFirst({
      where: { branchId, currency: 'USD' },
      orderBy: { effectiveAt: 'desc' },
    });
    return last
      ? Number(last.rate)
      : Number(process.env.CORMIER_USD_RATE ?? 132);
  }

  /** Balance (charges - payments) and age of the oldest unpaid charge (FIFO). */
  async state(
    customerId: string,
    db: Db = this.prisma,
    status?: string | null,
  ): Promise<AccountState> {
    const rows = await db.cormierAccountEntry.findMany({
      where: { customerId },
      orderBy: { createdAt: 'asc' },
      select: { kind: true, amountHtg: true, createdAt: true },
    });
    return this.stateOf(rows, status);
  }

  stateOf(
    rows: { kind: string; amountHtg: Prisma.Decimal; createdAt: Date }[],
    status?: string | null,
    limit = 0,
  ): AccountState {
    let paid = rows
      .filter((r) => r.kind === 'pay')
      .reduce((x, r) => x + Number(r.amountHtg), 0);
    let bal = -paid;
    let oldest = 0;
    for (const r of rows.filter((x) => x.kind === 'charge')) {
      const amt = Number(r.amountHtg);
      bal += amt;
      const used = Math.min(amt, paid);
      paid -= used;
      if (amt - used > 0.5)
        oldest = Math.max(
          oldest,
          Math.floor((Date.now() - r.createdAt.getTime()) / DAY),
        );
    }
    bal = round2(bal);
    const st: AccountState['status'] =
      status === 'Suspendu'
        ? 'Suspendu'
        : oldest > 30 || (limit > 0 && bal > limit)
          ? 'Bloqué'
          : oldest > 7
            ? 'En retard'
            : 'À jour';
    return { bal, oldestDays: oldest, status: st };
  }

  /**
   * Checks and records a charge to an account inside the payment transaction.
   * `prepaid` lines draw on the account's prepaid balance and never go negative.
   */
  async charge(
    tx: Prisma.TransactionClient,
    user: SessionUser,
    branchId: string,
    p: {
      accountId: string;
      amountHtg: number;
      prepaid: boolean;
      orderId: string;
      ref: string;
      clientRequestId: string;
    },
  ) {
    const acct = await tx.cormierCustomerProfile.findFirst({
      where: { customerId: p.accountId, branchId },
      include: { customer: { select: { name: true } } },
    });
    if (!acct?.creditStatus)
      throw new BadRequestException('Not a credit account');
    if (p.prepaid !== (acct.type === 'prepaid'))
      throw new BadRequestException(
        p.prepaid
          ? 'Not a prepaid account'
          : 'Use « Compte prépayé » for a prepaid account',
      );
    // Serialize charges on one account.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'cormier-acct:' + p.accountId}))`;
    const st = await this.state(p.accountId, tx, acct.creditStatus);
    if (st.status === 'Suspendu')
      throw new ForbiddenException({
        code: 'CREDIT_SUSPENDED',
        message: `${acct.customer.name}: account suspended`,
      });
    if (p.prepaid) {
      if (p.amountHtg > -st.bal + 0.5)
        throw new BadRequestException({
          code: 'PREPAID_INSUFFICIENT',
          message: `Prepaid balance ${round2(-st.bal)} HTG`,
        });
    } else {
      const limit = Number(acct.creditLimit);
      const over = limit > 0 && st.bal + p.amountHtg > limit + 0.5;
      if (
        (over || st.status === 'Bloqué') &&
        !user.permissions.includes('credit.manage')
      )
        throw new ForbiddenException({
          code: over ? 'CREDIT_LIMIT' : 'CREDIT_BLOCKED',
          message: over
            ? `Over the limit of ${acct.customer.name}`
            : `${acct.customer.name}: unpaid for more than 30 days`,
        });
    }
    await tx.cormierAccountEntry.create({
      data: {
        branchId,
        customerId: p.accountId,
        kind: 'charge',
        amountHtg: p.amountHtg,
        ref: p.ref,
        orderId: p.orderId,
        clientRequestId: p.clientRequestId,
        byId: user.id,
      },
    });
  }

  async create(user: SessionUser, branchId: string, dto: CreditAccountDto) {
    const n = await this.prisma.cormierCustomerProfile.count({
      where: { branchId },
    });
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = `${PREFIX[dto.type]}-${String(n + 1 + attempt).padStart(4, '0')}`;
      try {
        const c = await this.prisma.customer.create({
          data: {
            branchId,
            name: dto.name,
            phone: dto.phone || null,
            cormierProfile: {
              create: {
                branchId,
                code,
                type: dto.type,
                idDocType: dto.taxId ? 'NIF' : null,
                creditLimit: dto.limit,
                creditStatus: 'Actif',
                creditTerms: dto.terms,
                creditResponsible: dto.responsible,
                creditOpenedById: user.id,
                creditOpenedAt: new Date(),
              },
            },
          },
        });
        if (dto.taxId)
          await this.prisma.cormierCustomerProfile.update({
            where: { customerId: c.id },
            data: { idDocNumber: writeIdDoc(c.id, dto.taxId) },
          });
        await this.audit.record({
          userId: user.id,
          action: 'cormier.credit_opened',
          entity: 'Customer',
          entityId: c.id,
          metadata: {
            code,
            type: dto.type,
            limit: dto.limit,
            terms: dto.terms,
          },
        });
        return { id: c.id, code };
      } catch (e) {
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === 'P2002'
        )
          continue;
        throw e;
      }
    }
    throw new ConflictException('Account code unavailable, try again');
  }

  async setStatus(
    user: SessionUser,
    branchId: string,
    customerId: string,
    status: string,
  ) {
    const p = await this.prisma.cormierCustomerProfile.findFirst({
      where: { customerId, branchId },
    });
    if (!p?.creditStatus)
      throw new NotFoundException('Credit account not found');
    await this.prisma.cormierCustomerProfile.update({
      where: { customerId },
      data: { creditStatus: status },
    });
    await this.audit.record({
      userId: user.id,
      action:
        status === 'Suspendu'
          ? 'cormier.credit_suspended'
          : 'cormier.credit_reactivated',
      entity: 'Customer',
      entityId: customerId,
      metadata: { before: p.creditStatus, after: status },
    });
    return { ok: true };
  }

  /** Payment received on an account (créance, prepaid deposit). Cash goes to the register. */
  async collect(
    user: SessionUser,
    branchId: string,
    customerId: string,
    dto: AccountPaymentDto,
  ) {
    if (
      !user.permissions.includes('bills.print') &&
      !user.permissions.includes('credit.manage')
    )
      throw new ForbiddenException('Permission required');
    const dup = await this.prisma.cormierAccountEntry.findUnique({
      where: {
        branchId_clientRequestId: {
          branchId,
          clientRequestId: dto.clientRequestId,
        },
      },
    });
    if (dup) return { duplicate: true, ...(await this.state(customerId)) };
    const p = await this.prisma.cormierCustomerProfile.findFirst({
      where: { customerId, branchId },
    });
    if (!p?.creditStatus)
      throw new NotFoundException('Credit account not found');
    if (
      dto.currency === 'USD' &&
      !['Cash USD', 'Carte bancaire', 'Chèque', 'Virement'].includes(dto.method)
    )
      throw new BadRequestException(`${dto.method} is not taken in USD`);
    if (dto.method === 'Cash USD' && dto.currency !== 'USD')
      throw new BadRequestException('Cash USD is in USD');
    const cashLine = dto.method.startsWith('Cash');
    const session = await this.cash.open(branchId);
    if (cashLine && !session)
      throw new ConflictException({
        code: 'CASH_CLOSED',
        message: 'Open the cash register before taking cash',
      });
    const rate = dto.currency === 'USD' ? await this.usdRate(branchId) : 1;
    const htg = round2(dto.amount * rate);
    await this.prisma.cormierAccountEntry.create({
      data: {
        branchId,
        customerId,
        kind: 'pay',
        amountHtg: htg,
        method: dto.method,
        currency: dto.currency,
        amount: dto.amount,
        rate,
        ref: dto.reference,
        cashSessionId: cashLine ? session!.id : (session?.id ?? null),
        clientRequestId: dto.clientRequestId,
        byId: user.id,
      },
    });
    await this.audit.record({
      userId: user.id,
      action: 'cormier.credit_payment',
      entity: 'Customer',
      entityId: customerId,
      metadata: {
        method: dto.method,
        currency: dto.currency,
        amount: dto.amount,
        ref: dto.reference,
      },
    });
    return { duplicate: false, ...(await this.state(customerId)) };
  }

  /** Ledger and account settings for the interface (CL, CREDLOG, c.cr, c.bal). */
  async view(branchId: string) {
    const [profiles, entries] = await Promise.all([
      this.prisma.cormierCustomerProfile.findMany({
        where: { branchId, creditStatus: { not: null } },
        select: {
          customerId: true,
          creditLimit: true,
          creditStatus: true,
          creditTerms: true,
          creditResponsible: true,
          creditOpenedById: true,
          creditOpenedAt: true,
        },
      }),
      this.prisma.cormierAccountEntry.findMany({
        where: { branchId },
        orderBy: { createdAt: 'asc' },
        take: 20000,
      }),
    ]);
    const ids = new Set<string>([
      ...entries.map((e) => e.byId),
      ...profiles.map((p) => p.creditOpenedById ?? ''),
    ]);
    const names = new Map(
      (
        await this.prisma.user.findMany({
          where: { id: { in: [...ids] } },
          select: { id: true, name: true },
        })
      ).map((u) => [u.id, u.name]),
    );
    const byAcct = new Map<string, typeof entries>();
    for (const e of entries)
      (
        byAcct.get(e.customerId) ??
        byAcct.set(e.customerId, []).get(e.customerId)!
      ).push(e);
    const accounts: Record<
      string,
      { bal: number; cr: Record<string, unknown> }
    > = {};
    for (const p of profiles)
      accounts[p.customerId] = {
        bal: this.stateOf(
          byAcct.get(p.customerId) ?? [],
          p.creditStatus,
          Number(p.creditLimit),
        ).bal,
        cr: {
          by: names.get(p.creditOpenedById ?? '') ?? '',
          at: (p.creditOpenedAt ?? new Date()).toISOString().slice(0, 10),
          terms: p.creditTerms ?? 0,
          resp: p.creditResponsible ?? '',
          st: p.creditStatus,
        },
      };
    return {
      accounts,
      ledger: entries.map((e) => ({
        d: e.createdAt.toISOString().slice(0, 10),
        acct: e.customerId,
        k: e.kind === 'charge' ? 'charge' : 'pay',
        amt: Number(e.amountHtg),
        ref: e.method ? `${e.method} · ${e.ref}` : e.ref,
        by: names.get(e.byId) ?? '',
      })),
    };
  }
}
