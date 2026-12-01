import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  PosCustomerCreateDto,
  PosRoundDto,
  SessionUser,
} from '@nodedr-restaurant/types';
import { AuditService } from '../../audit/audit.service';
import { idDocNeedsSeal, maskIdDoc, readIdDoc, writeIdDoc } from './id-doc';
import { PrismaService } from '../../prisma/prisma.service';
import { OrdersService } from '../orders/orders.service';
import { CormierBillingService } from './cormier-billing.service';
import { CormierCashService } from './cormier-cash.service';
import { CormierCreditService } from './cormier-credit.service';
import { CormierVoidService } from './cormier-void.service';
import { CustomerLockService } from './customer-lock.service';
import { CormierStockService, type StockAlert } from './cormier-stock.service';
import { ficheTotals } from './cormier-pos.totals';

// Station names of the Cormier seed → keys used by the V15.7 interface.
const STATION_KEYS: Record<string, string> = {
  'cuisine principale': 'cuisine',
  'cuisine petit-déj.': 'pdj',
  'cuisine petit-déjeuner': 'pdj',
  bar: 'bar',
  grill: 'grill',
};
const stationKey = (s: { id: string; name: string }) =>
  STATION_KEYS[s.name.trim().toLowerCase()] ?? s.id;

const KOT_TO_UI: Record<string, string> = {
  NEW: 'New',
  ACCEPTED: 'Accepted',
  PREPARING: 'Preparing',
  READY: 'Ready',
  SERVED: 'Served',
  CANCELLED: 'Cancelled',
  REJECTED: 'Cancelled',
};

type HeldLine = { pid: string; q: number; note?: string };

const payView = (p: {
  method: string;
  currency: string;
  amount: Prisma.Decimal;
  amountHtg: Prisma.Decimal;
  reference: string | null;
}) => ({
  m: p.method,
  cur: p.currency,
  amt: Number(p.amount),
  htg: Number(p.amountHtg),
  ...(p.reference ? { ref: p.reference } : {}),
});

const hm = (d: Date) =>
  d.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Port-au-Prince',
  });
const dayHm = (d: Date) => {
  const today = new Date().toDateString() === d.toDateString();
  return today
    ? hm(d)
    : d.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        timeZone: 'America/Port-au-Prince',
      }) +
        ' ' +
        hm(d);
};

// Cormier RMS — POS of the V15.7 interface (étape 2). Gives the interface its
// data in the shape it already uses and takes its actions; all amounts are
// computed here, and orders, items and kitchen tickets go through NodeDR's
// OrdersService so its checks (availability, stock, realtime) still apply.
@Injectable()
export class CormierPosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly audit: AuditService,
    private readonly lock: CustomerLockService,
    private readonly billing: CormierBillingService,
    private readonly cash: CormierCashService,
    private readonly credit: CormierCreditService,
    private readonly stockSvc: CormierStockService,
  ) {}

  async bootstrap(user: SessionUser, branchId: string) {
    const [
      items,
      zones,
      customers,
      orders,
      held,
      usd,
      closed,
      register,
      credit,
    ] = await Promise.all([
      this.prisma.menuItem.findMany({
        where: { branchId, isActive: true },
        include: { category: true, station: true, cormierMeta: true },
        orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
      }),
      this.prisma.serviceZone.findMany({
        where: { branchId, isActive: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.customer.findMany({
        where: { branchId, cormierProfile: { isNot: null } },
        include: { cormierProfile: true },
        orderBy: { createdAt: 'asc' },
        take: 2000,
      }),
      this.openOrders(branchId),
      this.prisma.cormierRound.findMany({
        where: { branchId, hold: true, orderId: null },
        orderBy: { number: 'asc' },
      }),
      this.billing.usdRate(branchId),
      this.closedToday(branchId),
      this.cash.view(branchId),
      this.credit.view(branchId),
    ]);

    const userIds = new Set<string>();
    orders.forEach((o) =>
      o.cormierRounds.forEach((r) => userIds.add(r.createdById)),
    );
    held.forEach((r) => userIds.add(r.createdById));
    orders.forEach((o) => {
      if (o.cormierBilling?.discById) userIds.add(o.cormierBilling.discById);
      if (o.cormierBilling?.exemptById)
        userIds.add(o.cormierBilling.exemptById);
    });
    const prices = new Map(items.map((m) => [m.id, Number(m.price)]));
    const names = new Map(
      (
        await this.prisma.user.findMany({
          where: { id: { in: [...userIds] } },
          select: { id: true, name: true },
        })
      ).map((u) => [u.id, u.name]),
    );

    const stations: Record<string, string> = {};
    const menu = items.map((m) => {
      const st = m.station ? stationKey(m.station) : null;
      if (m.station && st) stations[st] = m.station.name;
      const meta = m.cormierMeta;
      return {
        id: m.id,
        n: m.name,
        fam: meta?.family ?? 'Restaurant',
        cat: m.category.name,
        sub: meta?.subcategory ?? m.category.name,
        p: Number(m.price),
        st,
        a: meta?.art ?? 'plate',
        ...(meta?.included ? { incl: 1 } : {}),
        ...(meta?.weekend ? { wk: 1 } : {}),
        ...(meta?.unit ? { u: meta.unit } : {}),
      };
    });

    const zoneName = new Map(zones.map((z) => [z.id, z.name]));
    const seeFull = user.permissions.includes('customers.manage');
    const sealLater: { id: string; plain: string }[] = [];
    const openByCustomer = new Map(orders.map((o) => [o.customerId!, o]));

    const comps = new Map(
      (
        await this.prisma.cormierComp.findMany({
          where: { orderId: { in: orders.map((o) => o.id) } },
          select: {
            orderItemId: true,
            reason: true,
            unitPrice: true,
            quantity: true,
            orderId: true,
          },
        })
      ).map((c) => [c.orderItemId, c]),
    );
    const voidWhy = new Map(
      (
        await this.prisma.cormierVoid.findMany({
          where: { orderId: { in: orders.map((o) => o.id) } },
          select: { orderItemId: true, reason: true },
        })
      ).map((v) => [v.orderItemId, v.reason]),
    );
    const accounts: Record<string, unknown> = {};
    const tickets: unknown[] = [];
    for (const o of orders) {
      const cid = o.customerId!;
      const rounds = [
        ...this.roundsOf(voidWhy, o, names, comps),
        ...held
          .filter((r) => r.customerId === cid)
          .map((r) => this.heldRound(r, names, prices)),
      ].sort((a, b) => a.no - b.no);
      const tt = {
        ...this.billing.totalsOf(o),
        comp: [...comps.values()]
          .filter((c) => c.orderId === o.id)
          .reduce((x, c) => x + Number(c.unitPrice) * c.quantity, 0),
      };
      const b = o.cormierBilling;
      accounts[cid] = {
        orderId: o.id,
        opened: dayHm(o.createdAt),
        openedBy: names.get(o.createdById) ?? rounds[0]?.srv ?? '',
        srv: names.get(o.createdById) ?? rounds[0]?.srv ?? '',
        otype: 'dine',
        rounds,
        cart: [],
        pays: o.cormierPayments.map(payView),
        disc: b?.discType
          ? {
              type: b.discType,
              v: Number(b.discValue),
              why: b.discReason ?? '',
              by: names.get(b.discById ?? '') ?? '',
            }
          : null,
        ex:
          b && (b.exemptTca || b.exemptSc)
            ? {
                tca: b.exemptTca,
                sc: b.exemptSc,
                why: b.exemptReason ?? '',
                ref: b.exemptRef ?? '',
                by: names.get(b.exemptById ?? '') ?? '',
              }
            : null,
        tip: b ? Number(b.tipHtg) : 0,
        tt,
      };
      tickets.push(
        ...this.ticketsOf(
          o,
          rounds.filter((r) => !r.hold),
        ),
      );
    }
    for (const r of held) {
      if (openByCustomer.has(r.customerId)) continue;
      const acc = (accounts[r.customerId] ??= {
        orderId: null,
        opened: dayHm(r.createdAt),
        openedBy: names.get(r.createdById) ?? '',
        srv: names.get(r.createdById) ?? '',
        otype: 'dine',
        rounds: [],
        cart: [],
        pays: [],
        disc: null,
        ex: null,
        tip: 0,
        tt: ficheTotals([]),
      }) as { rounds: unknown[] };
      acc.rounds.push(this.heldRound(r, names, prices));
    }

    const result = {
      serverTime: new Date().toISOString(),
      rates: {
        usd,
        service: 0.05,
        tca: 0.1,
      },
      stations,
      zones: zones.map((z) => z.name),
      menu,
      customers: customers.map((c) => {
        const p = c.cormierProfile!;
        const open = openByCustomer.get(c.id);
        const idNumber = readIdDoc(c.id, p.idDocNumber);
        if (idDocNeedsSeal(p.idDocNumber) && idNumber)
          sealLater.push({ id: c.id, plain: idNumber });
        const doc = p.idDocType && idNumber;
        return {
          id: c.id,
          code: p.code,
          name: c.name ?? '',
          phone: c.phone ?? '',
          type: p.type,
          zone: open?.serviceZoneId
            ? (zoneName.get(open.serviceZoneId) ?? '')
            : '',
          room: p.room ?? '',
          idm: doc
            ? [p.idDocType!, seeFull ? idNumber : maskIdDoc(idNumber)]
            : null,
          idMasked: !seeFull,
          limit: Number(p.creditLimit),
          bal: credit.accounts[c.id]?.bal ?? 0,
          ...(credit.accounts[c.id] ? { cr: credit.accounts[c.id].cr } : {}),
        };
      }),
      accounts,
      tickets,
      closed,
      cash: register.cash,
      paylog: register.paylog,
      ledger: credit.ledger,
    };
    if (sealLater.length)
      await Promise.all(
        sealLater.map((row) =>
          this.prisma.cormierCustomerProfile.update({
            where: { customerId: row.id },
            data: { idDocNumber: writeIdDoc(row.id, row.plain) },
          }),
        ),
      );
    return result;
  }

  // Invoices of the last 24 h, in the shape of the interface's invoice list.
  private async closedToday(branchId: string) {
    const rows = await this.prisma.cormierOrderBilling.findMany({
      where: {
        branchId,
        closedAt: { gte: new Date(Date.now() - 24 * 3600 * 1000) },
      },
      orderBy: { closedAt: 'desc' },
      take: 200,
      include: {
        order: {
          include: {
            items: true,
            cormierPayments: { orderBy: { createdAt: 'asc' } },
            customer: { include: { cormierProfile: true } },
            serviceZone: true,
            createdBy: { select: { name: true } },
          },
        },
      },
    });
    const refunds = await this.prisma.cormierRefund.findMany({
      where: {
        branchId,
        invoiceNo: { in: rows.map((r) => r.invoiceNo ?? '') },
      },
      orderBy: { createdAt: 'asc' },
    });
    const refundOf = new Map<
      string,
      { amt: number; why: string; no: string }
    >();
    for (const r of refunds) {
      const cur = refundOf.get(r.invoiceNo);
      refundOf.set(r.invoiceNo, {
        amt: (cur?.amt ?? 0) + Number(r.amountHtg),
        why: r.reason,
        no: r.creditNoteNo,
      });
    }
    return rows.map((b) => {
      const o = b.order;
      const tt = this.billing.totalsOf({ ...o, cormierBilling: b });
      return {
        id: b.invoiceNo,
        cid: o.customerId,
        name: o.customer?.name ?? o.guestName ?? '',
        room: o.customer?.cormierProfile?.room ?? '',
        t: b.closedAt ? hm(b.closedAt) : '',
        srv: o.createdBy?.name ?? '',
        zone: o.serviceZone?.name ?? '',
        tot: tt.tot,
        tt: { s: tt.s, disc: tt.disc, sc: tt.sc, tx: tt.tx, tot: tt.tot },
        ex:
          b.exemptTca || b.exemptSc
            ? {
                tca: b.exemptTca,
                sc: b.exemptSc,
                why: b.exemptReason ?? '',
                ref: b.exemptRef ?? '',
              }
            : null,
        tip: tt.tip,
        printed: 0,
        ref: refundOf.get(b.invoiceNo ?? '') ?? null,
        pays: o.cormierPayments.map(payView),
        lines: o.items
          .filter((i) => i.status !== 'CANCELLED')
          .map((i) => [i.menuItemId, i.quantity, Number(i.unitPriceSnapshot)]),
      };
    });
  }

  private openOrders(branchId: string) {
    return this.prisma.order.findMany({
      where: { branchId, status: 'OPEN', customerId: { not: null } },
      include: {
        items: true,
        kots: { include: { items: true, station: true } },
        cormierRounds: { orderBy: { number: 'asc' } },
        cormierBilling: true,
        cormierPayments: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  private roundsOf(
    voidWhy: Map<string, string>,
    o: Awaited<ReturnType<CormierPosService['openOrders']>>[number],
    names: Map<string, string>,
    comps: Map<
      string,
      { reason: string; unitPrice: Prisma.Decimal }
    > = new Map(),
  ) {
    const itemById = new Map(o.items.map((i) => [i.id, i]));
    return o.cormierRounds
      .filter((r) => !r.hold)
      .map((r) => {
        return {
          id: r.id,
          no: r.number,
          t: dayHm(r.sentAt ?? r.createdAt),
          srv: names.get(r.createdById) ?? '',
          hold: false,
          routed: true,
          stockApplied: true,
          orderedAt: (r.sentAt ?? r.createdAt).toISOString(),
          items: r.orderItemIds
            .map((id) => itemById.get(id))
            .filter((i): i is NonNullable<typeof i> => !!i)
            .map((i) => ({
              lineId: i.id,
              pid: i.menuItemId,
              q: i.quantity,
              note: i.kitchenNote ?? undefined,
              unitPrice: comps.has(i.id)
                ? Number(comps.get(i.id)!.unitPrice)
                : Number(i.unitPriceSnapshot),
              ...(comps.has(i.id)
                ? { comp: { why: comps.get(i.id)!.reason } }
                : {}),
              ...(i.status === 'CANCELLED'
                ? { void: { why: voidWhy.get(i.id) ?? 'Annulé' } }
                : {}),
            })),
        };
      });
  }

  private heldRound(
    r: {
      id: string;
      number: number;
      createdAt: Date;
      createdById: string;
      heldItems: Prisma.JsonValue;
    },
    names: Map<string, string>,
    prices: Map<string, number>,
  ) {
    const lines = (r.heldItems as HeldLine[] | null) ?? [];
    return {
      id: r.id,
      no: r.number,
      t: dayHm(r.createdAt),
      srv: names.get(r.createdById) ?? '',
      hold: true,
      orderedAt: r.createdAt.toISOString(),
      items: lines.map((l, i) => ({
        lineId: `${r.id}:${i}`,
        pid: l.pid,
        q: l.q,
        note: l.note,
        unitPrice: prices.get(l.pid) ?? 0,
      })),
    };
  }

  private ticketsOf(
    o: Awaited<ReturnType<CormierPosService['openOrders']>>[number],
    rounds: { no: number; srv: string; items: { lineId: string }[] }[],
  ) {
    const roundOfItem = new Map<string, number>();
    rounds.forEach((r, idx) =>
      r.items.forEach((l) => roundOfItem.set(l.lineId, idx)),
    );
    const itemById = new Map(o.items.map((i) => [i.id, i]));
    return o.kots
      .filter((k) => k.status !== 'REJECTED')
      .map((k) => {
        const idx = roundOfItem.get(k.items[0]?.orderItemId ?? '') ?? 0;
        const r = rounds[idx];
        return {
          id: k.id,
          cid: o.customerId,
          no: r?.no ?? 0,
          add: idx > 0,
          st: k.station ? stationKey(k.station) : 'cuisine',
          items: k.items
            .map((ki) => itemById.get(ki.orderItemId))
            .filter((i): i is NonNullable<typeof i> => !!i)
            .map((i) => [
              i.menuItemId,
              i.quantity,
              i.kitchenNote ?? '',
              null,
              k.createdAt.toISOString(),
              i.id,
            ]),
          status: KOT_TO_UI[k.status] ?? 'New',
          at: k.createdAt.getTime(),
          srv: r?.srv ?? '',
          ot: 'dine',
          orderedAt: k.createdAt.toISOString(),
          generalNote: '',
        };
      });
  }

  async createCustomer(
    user: SessionUser,
    branchId: string,
    dto: PosCustomerCreateDto,
  ) {
    const count = await this.prisma.cormierCustomerProfile.count({
      where: { branchId },
    });
    const prefix =
      dto.type === 'entreprise'
        ? 'CO'
        : dto.type === 'jbs'
          ? 'JBS'
          : dto.type === 'employe'
            ? 'EM'
            : 'CL';
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = `${prefix}-${String(count + 1 + attempt).padStart(5, '0')}`;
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
                room: dto.room || null,
                idDocType: dto.idDocType || null,
                creditLimit: dto.creditLimit ?? 0,
              },
            },
          },
        });
        if (dto.idDocNumber)
          await this.prisma.cormierCustomerProfile.update({
            where: { customerId: c.id },
            data: { idDocNumber: writeIdDoc(c.id, dto.idDocNumber) },
          });
        // No ID number in the audit log (CLAUDE.md).
        await this.audit.record({
          userId: user.id,
          action: 'customer.created',
          entity: 'Customer',
          entityId: c.id,
          metadata: {
            code,
            type: dto.type,
            hasIdDoc: !!dto.idDocNumber,
            branchId,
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
    throw new ConflictException('Customer code unavailable, try again');
  }

  async sendRound(
    user: SessionUser,
    branchId: string,
    customerId: string,
    dto: PosRoundDto,
  ) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, branchId },
      select: { id: true, name: true },
    });
    if (!customer) throw new NotFoundException('Customer not found');

    return this.lock.run(customerId, async () => {
      const dup = await this.prisma.cormierRound.findUnique({
        where: {
          branchId_clientRequestId: {
            branchId,
            clientRequestId: dto.clientRequestId,
          },
        },
      });
      if (dup) return { id: dup.id, no: dup.number, duplicate: true };

      const zone = dto.zone
        ? await this.prisma.serviceZone.findFirst({
            where: { branchId, name: dto.zone, isActive: true },
            select: { id: true },
          })
        : null;
      const round = await this.reserveRound(
        branchId,
        customerId,
        user.id,
        dto,
        zone?.id ?? null,
      );
      if (dto.hold) {
        await this.audit.record({
          userId: user.id,
          action: 'pos.round_held',
          entity: 'CormierRound',
          entityId: round.id,
          metadata: { no: round.number, customerId },
        });
        return { id: round.id, no: round.number, hold: true };
      }
      let stockAlerts: StockAlert[];
      try {
        stockAlerts = await this.pushToOrder(
          user,
          branchId,
          customer,
          round.id,
          dto.items,
          zone?.id ?? null,
        );
      } catch (e) {
        await this.prisma.cormierRound.delete({ where: { id: round.id } });
        throw e;
      }
      return { id: round.id, no: round.number, hold: false, stockAlerts };
    });
  }

  async launchRound(user: SessionUser, branchId: string, roundId: string) {
    const round = await this.prisma.cormierRound.findFirst({
      where: { id: roundId, branchId },
    });
    if (!round) throw new NotFoundException('Round not found');
    return this.lock.run(round.customerId, async () => {
      const fresh = await this.prisma.cormierRound.findUnique({
        where: { id: roundId },
      });
      if (!fresh?.hold) return { id: roundId, no: round.number, hold: false };
      const customer = await this.prisma.customer.findUniqueOrThrow({
        where: { id: round.customerId },
        select: { id: true, name: true },
      });
      const stockAlerts = await this.pushToOrder(
        user,
        branchId,
        customer,
        round.id,
        (round.heldItems as HeldLine[] | null) ?? [],
        round.serviceZoneId,
      );
      return { id: roundId, no: round.number, hold: false, stockAlerts };
    });
  }

  private async reserveRound(
    branchId: string,
    customerId: string,
    userId: string,
    dto: PosRoundDto,
    serviceZoneId: string | null,
  ) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const last = await this.prisma.cormierRound.aggregate({
        where: { branchId },
        _max: { number: true },
      });
      try {
        return await this.prisma.cormierRound.create({
          data: {
            branchId,
            customerId,
            number: Math.max(last._max.number ?? 4100, 4100) + 1,
            hold: dto.hold,
            heldItems: dto.hold
              ? (dto.items as Prisma.InputJsonValue)
              : Prisma.JsonNull,
            serviceZoneId,
            createdById: userId,
            clientRequestId: dto.clientRequestId,
          },
        });
      } catch (e) {
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === 'P2002'
        ) {
          const dup = await this.prisma.cormierRound.findUnique({
            where: {
              branchId_clientRequestId: {
                branchId,
                clientRequestId: dto.clientRequestId,
              },
            },
          });
          if (dup) throw new ConflictException('Round already recorded');
          continue;
        }
        throw e;
      }
    }
    throw new ConflictException('Could not number the round, try again');
  }

  // Held or new lines → NodeDR order items + kitchen tickets.
  private async pushToOrder(
    user: SessionUser,
    branchId: string,
    customer: { id: string; name: string | null },
    roundId: string,
    lines: HeldLine[],
    serviceZoneId: string | null,
  ) {
    if (!lines.length) throw new BadRequestException('Nothing to send');
    const items = lines.map((l) => ({
      menuItemId: l.pid,
      quantity: l.q,
      kitchenNote: l.note || undefined,
      modifierIds: [] as string[],
    }));
    const open = await this.prisma.order.findFirst({
      where: { branchId, customerId: customer.id, status: 'OPEN' },
      include: { items: { select: { id: true } } },
      orderBy: { createdAt: 'desc' },
    });
    let orderId: string;
    let newIds: string[];
    if (!open) {
      const created = await this.orders.createOrder(branchId, user.id, {
        type: 'DINE_IN',
        customerId: customer.id,
        guestName: (customer.name ?? 'Client').slice(0, 60),
        ...(serviceZoneId ? { serviceZoneId } : {}),
        items,
      });
      orderId = created.id;
      newIds = created.items.map((i: { id: string }) => i.id);
    } else {
      const before = new Set(open.items.map((i) => i.id));
      const updated = await this.orders.addItems(branchId, open.id, items);
      orderId = open.id;
      newIds = updated.items
        .map((i: { id: string }) => i.id)
        .filter((id: string) => !before.has(id));
    }
    const round = await this.prisma.cormierRound.update({
      where: { id: roundId },
      data: {
        orderId,
        orderItemIds: newIds,
        hold: false,
        heldItems: Prisma.JsonNull,
        sentAt: new Date(),
      },
    });
    await this.audit.record({
      userId: user.id,
      action: 'pos.round_sent',
      entity: 'CormierRound',
      entityId: round.id,
      metadata: {
        no: round.number,
        orderId,
        customerId: customer.id,
        lines: newIds.length,
      },
    });
    // Ingredients leave the place of each line's preparation centre now (D-021).
    return this.stockSvc.consumeRound(user.id, branchId, round.id);
  }

  async setTicketStatus(
    user: SessionUser,
    branchId: string,
    kotId: string,
    status: string,
  ) {
    const r = await this.orders.updateKotStatus(
      branchId,
      kotId,
      status.toUpperCase(),
      user.id,
    );
    const kot = await this.prisma.kot.findUnique({
      where: { id: kotId },
      select: { orderId: true },
    });
    if (kot) await CormierVoidService.syncCancelled(this.prisma, kot.orderId);
    return r;
  }
}
