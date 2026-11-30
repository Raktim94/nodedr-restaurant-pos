import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PaymentMethod, Prisma } from '@prisma/client';
import {
  CORMIER_PAYMENT_METHODS,
  type PosDiscountDto,
  type PosPaymentDto,
  type PosTaxExemptDto,
  type SessionUser,
} from '@nodedr-restaurant/types';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CormierStockService } from './cormier-stock.service';
import { OrdersService } from '../orders/orders.service';
import {
  CORMIER_SETTLED_EPSILON,
  ficheTotals,
  round2,
} from './cormier-pos.totals';
import { CormierCashService } from './cormier-cash.service';
import { CormierCreditService } from './cormier-credit.service';
import { CustomerLockService } from './customer-lock.service';

const CASH_METHODS = new Set(['Cash HTG', 'Cash USD']);
const CHANGE = 'Rendu monnaie';
// Discounts above this need discounts.unlimited (V15.7: > 20 % = responsable).
const DISCOUNT_PCT_LIMIT = 20;
const NODEDR_METHOD: Record<string, PaymentMethod> = {
  'Cash HTG': 'CASH',
  'Cash USD': 'CASH',
  'Carte bancaire': 'CARD',
  MonCash: 'WALLET',
  NatCash: 'WALLET',
  Chèque: 'OTHER',
  Virement: 'BANK_TRANSFER',
  Crédit: 'OTHER',
  'Compte prépayé': 'OTHER',
};
const ACCOUNT_METHODS = new Set(['Crédit', 'Compte prépayé']);

type Tx = Prisma.TransactionClient;

// Cormier RMS — encaissement of a fiche (étape 2d, D-003 / D-004 / D-015).
// Payments are kept in their own currency with the rate of the moment; the
// bill (discount, tax removal, tip) and the balance are computed here only.
// When the balance reaches zero the fiche is closed once: invoice number,
// NodeDR order PAID with its payments in HTG, stock deducted exactly once.
@Injectable()
export class CormierBillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly stockSvc: CormierStockService,
    private readonly audit: AuditService,
    private readonly lock: CustomerLockService,
    private readonly cash: CormierCashService,
    private readonly credit: CormierCreditService,
  ) {}

  async usdRate(branchId: string, db: Tx | PrismaService = this.prisma) {
    const last = await db.cormierExchangeRate.findFirst({
      where: { branchId, currency: 'USD' },
      orderBy: { effectiveAt: 'desc' },
    });
    return last
      ? Number(last.rate)
      : Number(process.env.CORMIER_USD_RATE ?? 132);
  }

  async setRate(user: SessionUser, branchId: string, usd: number) {
    const before = await this.usdRate(branchId);
    const row = await this.prisma.cormierExchangeRate.create({
      data: { branchId, currency: 'USD', rate: usd, setById: user.id },
    });
    await this.audit.record({
      userId: user.id,
      action: 'cormier.rate_changed',
      entity: 'CormierExchangeRate',
      entityId: row.id,
      metadata: { branchId, before, after: usd },
    });
    return { usd };
  }

  private async openOrder(
    db: Tx | PrismaService,
    branchId: string,
    customerId: string,
  ) {
    const order = await db.order.findFirst({
      where: { branchId, customerId, status: 'OPEN' },
      include: { items: true, cormierBilling: true, cormierPayments: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!order)
      throw new NotFoundException(
        'No open fiche with sent items for this customer',
      );
    return order;
  }

  /** Server totals of an order (sent, non-cancelled lines). */
  totalsOf(order: {
    items: {
      quantity: number;
      unitPriceSnapshot: Prisma.Decimal;
      status: string;
    }[];
    cormierBilling: {
      discType: string | null;
      discValue: Prisma.Decimal | null;
      exemptTca: boolean;
      exemptSc: boolean;
      tipHtg: Prisma.Decimal;
    } | null;
    cormierPayments: { amountHtg: Prisma.Decimal }[];
  }) {
    const b = order.cormierBilling;
    return ficheTotals(
      [
        {
          hold: false,
          items: order.items.map((i) => ({
            unitPrice: Number(i.unitPriceSnapshot),
            q: i.quantity,
            void: i.status === 'CANCELLED',
          })),
        },
      ],
      {
        disc:
          b?.discType && b.discValue
            ? { type: b.discType as 'pct' | 'amt', value: Number(b.discValue) }
            : null,
        exemptTca: b?.exemptTca,
        exemptSc: b?.exemptSc,
        tip: b ? Number(b.tipHtg) : 0,
        paid: order.cormierPayments.reduce(
          (x, p) => x + Number(p.amountHtg),
          0,
        ),
      },
    );
  }

  private async billing(
    db: Tx | PrismaService,
    orderId: string,
    branchId: string,
  ) {
    return db.cormierOrderBilling.upsert({
      where: { orderId },
      update: {},
      create: { orderId, branchId },
    });
  }

  async discount(
    user: SessionUser,
    branchId: string,
    customerId: string,
    dto: PosDiscountDto,
  ) {
    if (
      dto.type === 'pct' &&
      dto.value > DISCOUNT_PCT_LIMIT &&
      !user.permissions.includes('discounts.unlimited')
    )
      throw new ForbiddenException({
        code: 'DISCOUNT_APPROVAL',
        message: `Discount above ${DISCOUNT_PCT_LIMIT} % needs a manager`,
      });
    if (dto.type === 'pct' && dto.value > 100)
      throw new BadRequestException('Discount above 100 %');
    return this.lock.run(customerId, async () => {
      const order = await this.openOrder(this.prisma, branchId, customerId);
      const before = order.cormierBilling;
      await this.billing(this.prisma, order.id, branchId);
      await this.prisma.cormierOrderBilling.update({
        where: { orderId: order.id },
        data: {
          discType: dto.type,
          discValue: dto.value,
          discReason: dto.reason,
          discById: user.id,
        },
      });
      await this.audit.record({
        userId: user.id,
        action: 'cormier.discount_applied',
        entity: 'Order',
        entityId: order.id,
        metadata: {
          before: before?.discType
            ? { type: before.discType, value: Number(before.discValue) }
            : null,
          after: { type: dto.type, value: dto.value },
          reason: dto.reason,
        },
      });
      return { ok: true };
    });
  }

  async removeDiscount(
    user: SessionUser,
    branchId: string,
    customerId: string,
  ) {
    return this.lock.run(customerId, async () => {
      const order = await this.openOrder(this.prisma, branchId, customerId);
      const b = order.cormierBilling;
      if (!b?.discType) return { ok: true };
      await this.prisma.cormierOrderBilling.update({
        where: { orderId: order.id },
        data: {
          discType: null,
          discValue: null,
          discReason: null,
          discById: null,
        },
      });
      await this.audit.record({
        userId: user.id,
        action: 'cormier.discount_removed',
        entity: 'Order',
        entityId: order.id,
        metadata: { before: { type: b.discType, value: Number(b.discValue) } },
      });
      return { ok: true };
    });
  }

  // D-004: never automatic, permission tax.exempt, reason + supporting document.
  async exempt(
    user: SessionUser,
    branchId: string,
    customerId: string,
    dto: PosTaxExemptDto | null,
  ) {
    return this.lock.run(customerId, async () => {
      const order = await this.openOrder(this.prisma, branchId, customerId);
      const before = order.cormierBilling;
      await this.billing(this.prisma, order.id, branchId);
      await this.prisma.cormierOrderBilling.update({
        where: { orderId: order.id },
        data: dto
          ? {
              exemptTca: dto.tca,
              exemptSc: dto.sc,
              exemptReason: dto.reason,
              exemptRef: dto.ref,
              exemptById: user.id,
            }
          : {
              exemptTca: false,
              exemptSc: false,
              exemptReason: null,
              exemptRef: null,
              exemptById: null,
            },
      });
      await this.audit.record({
        userId: user.id,
        action: dto ? 'cormier.tax_exempted' : 'cormier.tax_restored',
        entity: 'Order',
        entityId: order.id,
        metadata: {
          before: { tca: !!before?.exemptTca, sc: !!before?.exemptSc },
          after: dto ? { tca: dto.tca, sc: dto.sc } : { tca: false, sc: false },
          reason: dto?.reason,
          ref: dto?.ref,
        },
      });
      return { ok: true };
    });
  }

  async changeZone(
    user: SessionUser,
    branchId: string,
    customerId: string,
    zone: string,
  ) {
    const z = await this.prisma.serviceZone.findFirst({
      where: { branchId, name: zone, isActive: true },
      select: { id: true },
    });
    if (!z) throw new BadRequestException('Unknown zone');
    return this.lock.run(customerId, async () => {
      const order = await this.prisma.order.findFirst({
        where: { branchId, customerId, status: 'OPEN' },
        select: { id: true, serviceZoneId: true },
      });
      // Not sent yet: the zone goes with the first round.
      if (!order) return { ok: true, pending: true };
      if (order.serviceZoneId === z.id) return { ok: true };
      await this.orders.updateOrder(branchId, order.id, user.id, {
        serviceZoneId: z.id,
      });
      return { ok: true };
    });
  }

  async pay(
    user: SessionUser,
    branchId: string,
    customerId: string,
    dto: PosPaymentDto,
  ) {
    return this.lock.run(customerId, async () => {
      const first = `${dto.clientRequestId}:0`;
      const dup = await this.prisma.cormierPayment.findUnique({
        where: {
          branchId_clientRequestId: { branchId, clientRequestId: first },
        },
      });
      if (dup) return this.result(branchId, dup.orderId, true);

      const held = await this.prisma.cormierRound.count({
        where: { branchId, customerId, hold: true, orderId: null },
      });
      if (held)
        throw new ConflictException({
          code: 'HOLD_PENDING',
          message: 'Launch or cancel held rounds before payment',
        });

      let closedOrderId: string | null = null;
      const orderId = await this.prisma.$transaction(
        async (tx) => {
          const order = await this.openOrder(tx, branchId, customerId);
          if (order.cormierBilling?.closedAt)
            throw new ConflictException('Fiche already closed');
          const rate = await this.usdRate(branchId, tx);
          const before = this.totalsOf(order);
          const due0 = round2(before.due + dto.tip);
          if (due0 <= CORMIER_SETTLED_EPSILON && before.tot > 0)
            throw new ConflictException('Nothing left to pay');

          const lines = dto.lines.map((l) => {
            const allowed = CORMIER_PAYMENT_METHODS[
              l.method
            ] as readonly string[];
            if (!allowed.includes(l.currency))
              throw new BadRequestException(
                `${l.method} is not taken in ${l.currency}`,
              );
            const r = l.currency === 'USD' ? rate : 1;
            const accountId =
              l.method === 'Compte prépayé'
                ? (l.accountId ?? customerId)
                : l.method === 'Crédit'
                  ? l.accountId
                  : undefined;
            if (l.method === 'Crédit' && !accountId)
              throw new BadRequestException('Choose the account to charge');
            return { ...l, accountId, rate: r, htg: round2(l.amount * r) };
          });
          const got = round2(lines.reduce((x, l) => x + l.htg, 0));
          const nonCash = round2(
            lines
              .filter((l) => !CASH_METHODS.has(l.method))
              .reduce((x, l) => x + l.htg, 0),
          );
          if (nonCash > due0 + CORMIER_SETTLED_EPSILON)
            throw new BadRequestException(
              'Card, mobile money, cheque and transfer cannot exceed the balance',
            );
          const change = round2(got - due0);
          const hasCash = lines.some((l) => CASH_METHODS.has(l.method));
          if (change > CORMIER_SETTLED_EPSILON && !hasCash)
            throw new BadRequestException('Overpayment without cash');

          // Cash goes into the open register session (étape 3a).
          const session = await this.cash.open(branchId, tx);
          if (!session && (hasCash || change > CORMIER_SETTLED_EPSILON))
            throw new ConflictException({
              code: 'CASH_CLOSED',
              message: 'Open the cash register before taking cash',
            });
          const cashSessionId = session?.id ?? null;

          await this.billing(tx, order.id, branchId);
          if (dto.tip > 0)
            await tx.cormierOrderBilling.update({
              where: { orderId: order.id },
              data: { tipHtg: { increment: dto.tip } },
            });
          await tx.cormierPayment.createMany({
            data: [
              ...lines.map((l, i) => ({
                branchId,
                orderId: order.id,
                method: l.method,
                currency: l.currency,
                amount: l.amount,
                rate: l.rate,
                amountHtg: l.htg,
                reference: l.reference || null,
                clientRequestId: `${dto.clientRequestId}:${i}`,
                createdById: user.id,
                cashSessionId,
                accountId: l.accountId ?? null,
              })),
              ...(change > CORMIER_SETTLED_EPSILON
                ? [
                    {
                      branchId,
                      orderId: order.id,
                      method: CHANGE,
                      currency: 'HTG',
                      amount: -Math.round(change),
                      rate: 1,
                      amountHtg: -Math.round(change),
                      reference: null,
                      clientRequestId: `${dto.clientRequestId}:change`,
                      createdById: user.id,
                      cashSessionId,
                    },
                  ]
                : []),
            ],
          });

          // Credit / prepaid lines: charge the account (checks status and limit).
          for (const [i, l] of lines.entries())
            if (l.accountId && ACCOUNT_METHODS.has(l.method))
              await this.credit.charge(tx, user, branchId, {
                accountId: l.accountId,
                amountHtg: l.htg,
                prepaid: l.method === 'Compte prépayé',
                orderId: order.id,
                ref: `Fiche ${order.orderNumber}${l.accountId !== customerId ? ` · ${order.guestName ?? ''}` : ''}`,
                clientRequestId: `${dto.clientRequestId}:${i}:acct`,
              });

          const after = await this.openOrder(tx, branchId, customerId);
          const tt = this.totalsOf(after);
          if (tt.due <= CORMIER_SETTLED_EPSILON) {
            await this.close(tx, user, branchId, after, tt);
            closedOrderId = order.id;
          }
          return order.id;
        },
        { timeout: 20000 },
      );
      if (closedOrderId) {
        const rounds = await this.prisma.cormierRound.findMany({
          where: { orderId: closedOrderId },
          select: { id: true },
        });
        for (const r of rounds)
          await this.stockSvc.consumeRound(user.id, branchId, r.id);
      }

      await this.audit.record({
        userId: user.id,
        action: 'cormier.payment',
        entity: 'Order',
        entityId: orderId,
        metadata: {
          lines: dto.lines.map((l) => ({
            method: l.method,
            currency: l.currency,
            amount: l.amount,
          })),
          tip: dto.tip,
          closed: !!closedOrderId,
        },
      });
      return this.result(branchId, orderId, false);
    });
  }

  // Closes a settled fiche exactly once (same transaction as the last payment).
  private async close(
    tx: Tx,
    user: SessionUser,
    branchId: string,
    order: Awaited<ReturnType<CormierBillingService['openOrder']>>,
    tt: ReturnType<typeof ficheTotals>,
  ) {
    // Invoice numbers are sequential per branch: one closing at a time.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'cormier-invoice:' + branchId}))`;
    const closed = await tx.cormierOrderBilling.count({
      where: { branchId, invoiceNo: { not: null } },
    });
    const invoiceNo = `F-RMS-${String(2001 + closed).padStart(4, '0')}`;
    await tx.cormierOrderBilling.update({
      where: { orderId: order.id },
      data: {
        invoiceNo,
        closedAt: new Date(),
        closedById: user.id,
        total: tt.tot,
      },
    });
    // NodeDR's own books: one payment row per method, in HTG, net of change.
    const byMethod = new Map<PaymentMethod, number>();
    for (const p of order.cormierPayments) {
      const m =
        p.method === CHANGE ? 'CASH' : (NODEDR_METHOD[p.method] ?? 'OTHER');
      byMethod.set(m, round2((byMethod.get(m) ?? 0) + Number(p.amountHtg)));
    }
    for (const [method, amount] of byMethod)
      if (amount > 0)
        await tx.payment.create({
          data: {
            orderId: order.id,
            method,
            amount,
            reference: `Cormier ${invoiceNo}`,
            createdById: user.id,
            clientRequestId: `cormier:${invoiceNo}:${method}`,
          },
        });
    await tx.order.update({
      where: { id: order.id },
      data: {
        status: 'PAID',
        subtotal: tt.s,
        discountAmount: tt.disc,
        taxAmount: round2(tt.sc + tt.tx),
        tipAmount: tt.tip,
        totalAmount: tt.tot,
        billedAt: new Date(),
      },
    });
    // Stock left with each round when it was sent (D-021); the safety pass in
    // pay() covers a round whose deduction failed.
  }

  private async result(branchId: string, orderId: string, duplicate: boolean) {
    const order = await this.prisma.order.findFirstOrThrow({
      where: { id: orderId, branchId },
      include: { items: true, cormierBilling: true, cormierPayments: true },
    });
    const tt = this.totalsOf(order);
    return {
      duplicate,
      closed: !!order.cormierBilling?.closedAt,
      invoiceNo: order.cormierBilling?.invoiceNo ?? null,
      tt,
    };
  }
}
