import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { SessionUser } from '@nodedr-restaurant/types';
import { PrismaService } from '../../prisma/prisma.service';

const TZ = 'America/Port-au-Prince';
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const r3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;
const UNIT: Record<string, string> = {
  KG: 'kg',
  G: 'g',
  L: 'L',
  ML: 'ml',
  PIECE: 'u',
  DOZEN: 'douzaine',
  PACK: 'paquet',
  BOX: 'caisse',
};
export const OTHER = 'Autres';
export type Period = 'day' | 'week' | 'month';

// Start of the day / ISO week / month in Haiti time, as a UTC instant.
export function periodStart(period: Period, now = new Date()): Date {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const local = new Date(`${parts.year}-${parts.month}-${parts.day}T00:00:00Z`);
  if (period === 'week') {
    const dow = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(
      parts.weekday,
    );
    local.setUTCDate(local.getUTCDate() - dow);
  } else if (period === 'month') local.setUTCDate(1);
  // Haiti offset at that date (UTC-5 or UTC-4 in summer).
  const off =
    new Date(local.toLocaleString('en-US', { timeZone: 'UTC' })).getTime() -
    new Date(local.toLocaleString('en-US', { timeZone: TZ })).getTime();
  return new Date(local.getTime() + off);
}

type Acc = {
  sales: number;
  theo: number;
  real: number;
  courtesy: number;
  waste: number;
  count: number;
};
type ItemAcc = {
  name: string;
  unit: string;
  theoQty: number;
  realQty: number;
  cost: number;
  place: string;
};

// Cormier RMS étape 4d (D-024): food cost per department (= stock place of the
// preparation centre). Net sales: lines sold at a price, fiche discount spread
// pro rata. Theoretical: recipe cost of those lines / net sales. Real: what
// left the place (sent lines minus what came back, voided after preparation,
// declared losses, count shortfalls) minus offered lines, shown apart.
// Production is internal (inputs become a prepared item) and not counted twice.
@Injectable()
export class CormierFoodCostService {
  constructor(private readonly prisma: PrismaService) {}

  async report(user: SessionUser, branchId: string, period: Period = 'week') {
    if (
      !user.permissions.some((p) =>
        ['inventory.manage', 'reports.financial.view'].includes(p),
      )
    )
      throw new ForbiddenException('Costs are restricted');
    if (!['day', 'week', 'month'].includes(period))
      throw new BadRequestException('period');
    const from = periodStart(period);
    const to = new Date();
    const [places, rounds, usage, waste, adjust] = await Promise.all([
      this.prisma.stockLocation.findMany({ where: { branchId } }),
      this.prisma.cormierRound.findMany({
        where: { branchId, hold: false, sentAt: { gte: from, lte: to } },
        select: { id: true, orderItemIds: true },
      }),
      this.prisma.cormierStockUsage.findMany({
        where: { branchId, createdAt: { gte: from, lte: to } },
      }),
      this.prisma.cormierWaste.findMany({
        where: {
          branchId,
          alreadyDeducted: false,
          createdAt: { gte: from, lte: to },
        },
      }),
      this.prisma.stockMovement.findMany({
        where: {
          branchId,
          type: 'ADJUSTMENT',
          note: { startsWith: 'INV-' },
          createdAt: { gte: from, lte: to },
        },
      }),
    ]);
    const placeName = new Map(places.map((p) => [p.id, p.name]));
    const roundOfItem = new Map<string, string>();
    for (const r of rounds)
      for (const id of r.orderItemIds) roundOfItem.set(id, r.id);
    const lines = await this.prisma.orderItem.findMany({
      where: {
        id: { in: [...roundOfItem.keys()] },
        status: { not: 'CANCELLED' },
      },
      select: {
        id: true,
        orderId: true,
        menuItemId: true,
        quantity: true,
        unitPriceSnapshot: true,
        nameSnapshot: true,
        menuItem: { select: { station: { select: { name: true } } } },
      },
    });
    const comps = new Set(
      (
        await this.prisma.cormierComp.findMany({
          where: { orderItemId: { in: lines.map((l) => l.id) } },
          select: { orderItemId: true },
        })
      ).map((c) => c.orderItemId),
    );
    // Recipe taken at send, per unit: by line, else by round and product (split lines).
    const byLine = new Map<string, typeof usage>();
    const byRoundItem = new Map<string, typeof usage>();
    for (const u of usage) {
      byLine.set(u.orderItemId, [...(byLine.get(u.orderItemId) ?? []), u]);
      const k = `${u.roundId}|${u.menuItemId}`;
      if (
        !(byRoundItem.get(k) ?? []).some(
          (x) => x.ingredientId === u.ingredientId,
        )
      )
        byRoundItem.set(k, [...(byRoundItem.get(k) ?? []), u]);
    }
    const ingIds = [
      ...new Set([
        ...usage.map((u) => u.ingredientId),
        ...waste.map((w) => w.ingredientId),
        ...adjust.map((a) => a.ingredientId),
      ]),
    ];
    const ings = new Map(
      (
        await this.prisma.ingredient.findMany({
          where: { id: { in: ingIds } },
          select: { id: true, name: true, unit: true, costPerUnit: true },
        })
      ).map((i) => [i.id, i]),
    );
    const dept = new Map<string, Acc>();
    const acc = (name: string) => {
      if (!dept.has(name))
        dept.set(name, {
          sales: 0,
          theo: 0,
          real: 0,
          courtesy: 0,
          waste: 0,
          count: 0,
        });
      return dept.get(name)!;
    };
    const items = new Map<string, ItemAcc>();
    const item = (ingredientId: string, place: string) => {
      const k = `${ingredientId}|${place}`;
      if (!items.has(k)) {
        const i = ings.get(ingredientId);
        items.set(k, {
          name: i?.name ?? '',
          unit: i ? (UNIT[i.unit] ?? i.unit) : '',
          theoQty: 0,
          realQty: 0,
          cost: Number(i?.costPerUnit ?? 0),
          place,
        });
      }
      return items.get(k)!;
    };
    const placeOfStation = (station?: string | null) => {
      const p =
        station &&
        places.find((x) => x.name.toLowerCase() === station.toLowerCase());
      return p ? p.name : OTHER;
    };
    // Fiche discount spread over the lines of the fiche, pro rata (D-024).
    const orderIds = [...new Set(lines.map((l) => l.orderId))];
    const [billing, allLines] = await Promise.all([
      this.prisma.cormierOrderBilling.findMany({
        where: { orderId: { in: orderIds }, discType: { not: null } },
      }),
      this.prisma.orderItem.findMany({
        where: { orderId: { in: orderIds }, status: { not: 'CANCELLED' } },
        select: { orderId: true, quantity: true, unitPriceSnapshot: true },
      }),
    ]);
    const subtotal = new Map<string, number>();
    for (const l of allLines)
      subtotal.set(
        l.orderId,
        (subtotal.get(l.orderId) ?? 0) +
          Number(l.unitPriceSnapshot) * l.quantity,
      );
    const factor = new Map<string, number>();
    for (const b of billing) {
      const sub = subtotal.get(b.orderId) ?? 0;
      if (sub <= 0 || !b.discValue) continue;
      const v = Number(b.discValue);
      const disc = Math.min(
        sub,
        b.discType === 'pct' ? (sub * Math.min(100, v)) / 100 : v,
      );
      factor.set(b.orderId, 1 - disc / sub);
    }
    // Sales and theoretical cost of the lines still on the bill. Offered lines
    // are a management decision: their cost is shown apart and taken out of the
    // real cost compared with the theoretical one (D-024).
    for (const l of lines) {
      const d = placeOfStation(l.menuItem?.station?.name);
      const recipe =
        byLine.get(l.id) ??
        byRoundItem.get(`${roundOfItem.get(l.id)}|${l.menuItemId}`) ??
        [];
      if (comps.has(l.id)) {
        for (const u of recipe) {
          const p = (u.locationId && placeName.get(u.locationId)) || d;
          const q = Number(u.perUnit) * l.quantity;
          acc(p).courtesy += q * Number(u.unitCost);
          item(u.ingredientId, p).realQty -= q;
        }
        continue;
      }
      const a = acc(d);
      a.sales +=
        Number(l.unitPriceSnapshot) * l.quantity * (factor.get(l.orderId) ?? 1);
      a.theo += recipe.reduce(
        (s, u) => s + Number(u.perUnit) * l.quantity * Number(u.unitCost),
        0,
      );
      for (const u of recipe) {
        const it = item(
          u.ingredientId,
          (u.locationId && placeName.get(u.locationId)) || d,
        );
        it.theoQty += Number(u.perUnit) * l.quantity;
      }
    }
    // Real: what left each place.
    for (const u of usage) {
      const p = (u.locationId && placeName.get(u.locationId)) || OTHER;
      const q = Number(u.quantity) - Number(u.returned);
      acc(p).real += q * Number(u.unitCost);
      item(u.ingredientId, p).realQty += q;
    }
    for (const w of waste) {
      const p = (w.locationId && placeName.get(w.locationId)) || OTHER;
      const v = Number(w.quantity) * Number(w.unitCost);
      acc(p).real += v;
      acc(p).waste += v;
      item(w.ingredientId, p).realQty += Number(w.quantity);
    }
    for (const m of adjust) {
      const p = (m.locationId && placeName.get(m.locationId)) || OTHER;
      const q = -Number(m.quantity); // a shortfall (negative adjustment) is consumption
      const v = q * Number(ings.get(m.ingredientId)?.costPerUnit ?? 0);
      acc(p).real += v;
      acc(p).count += v;
      item(m.ingredientId, p).realQty += q;
    }
    for (const a of dept.values()) a.real -= a.courtesy;
    const pct = (v: number, s: number) => (s > 0 ? r2((v / s) * 100) : null);
    const departments = [...dept.entries()]
      .filter(([, a]) => a.sales || a.real || a.theo)
      .map(([name, a]) => ({
        name,
        beverage: /bar/i.test(name),
        sales: r2(a.sales),
        theoretical: r2(a.theo),
        real: r2(a.real),
        theoreticalPct: pct(a.theo, a.sales),
        realPct: pct(a.real, a.sales),
        courtesy: r2(a.courtesy),
        waste: r2(a.waste),
        countGap: r2(a.count),
      }))
      .sort((a, b) => b.sales - a.sales);
    const variances = [...items.values()]
      .map((i) => ({
        name: i.name,
        place: i.place,
        unit: i.unit,
        theoretical: r3(i.theoQty),
        real: r3(i.realQty),
        value: r2((i.realQty - i.theoQty) * i.cost),
      }))
      .filter((v) => Math.abs(v.value) >= 0.5)
      .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
      .slice(0, 8);
    const total = departments.reduce(
      (s, d) => ({
        sales: s.sales + d.sales,
        theo: s.theo + d.theoretical,
        real: s.real + d.real,
      }),
      { sales: 0, theo: 0, real: 0 },
    );
    return {
      period,
      from: from.toISOString(),
      to: to.toISOString(),
      departments,
      variances,
      total: {
        sales: r2(total.sales),
        theoretical: r2(total.theo),
        real: r2(total.real),
        theoreticalPct: pct(total.theo, total.sales),
        realPct: pct(total.real, total.sales),
        courtesy: r2(departments.reduce((s, d) => s + d.courtesy, 0)),
        waste: r2(departments.reduce((s, d) => s + d.waste, 0)),
      },
    };
  }
}
