import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { SessionUser } from '@nodedr-restaurant/types';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { InventoryService } from '../inventory/inventory.service';
import { StockService } from '../inventory/stock.service';

type Tx = Prisma.TransactionClient;
const Dec = (v: Prisma.Decimal.Value) => new Prisma.Decimal(v);
const r3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;

// Places of the V15.7 prototype, in its order. Created by the dev seed; real
// places are configured by Cormier (NodeDR stock locations).
export const UNPLACED = 'Non placé';
const UNIT_LABEL: Record<string, string> = {
  KG: 'kg',
  G: 'g',
  L: 'L',
  ML: 'ml',
  PIECE: 'u',
  DOZEN: 'douzaine',
  PACK: 'paquet',
  BOX: 'caisse',
};
const MOVE_LABEL: Record<string, string> = {
  OPENING: 'Ajustement',
  PRODUCTION_USE: 'Production',
  PRODUCTION: 'Production',
  RECEIPT: 'Réception',
  WASTE: 'Perte',
  ADJUSTMENT: 'Ajustement',
  CONSUMPTION: 'Consommation',
  REVERSAL: 'Ajustement',
  PURCHASE_RETURN: 'Retour fournisseur',
};
const hm = (d: Date) =>
  d.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Port-au-Prince',
  });

export interface StockAlert {
  kind: 'NO_RECIPE' | 'NO_PLACE' | 'SHORT';
  item: string;
  place?: string;
}

// Cormier RMS étape 4a (D-021): a round takes its ingredients when it is sent,
// from the stock place named like its preparation centre (Cuisine principale,
// Bar, Grill…). Service is never blocked: a shortage drives the place negative
// and comes back as an alert. NodeDR keeps the item total (Ingredient.currentStock,
// batches, movements); StockLevel says how much of it sits in each place.
@Injectable()
export class CormierStockService {
  private readonly log = new Logger(CormierStockService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
    private readonly stock: StockService,
    private readonly audit: AuditService,
  ) {}

  // Idempotent: lines that already have usage rows are skipped, so a retry, a
  // launch after Hold or the safety pass at invoice close never deducts twice.
  async consumeRound(
    userId: string,
    branchId: string,
    roundId: string,
  ): Promise<StockAlert[]> {
    try {
      const alerts = await this.prisma.$transaction(
        (tx) => this.consumeRoundTx(tx, userId, branchId, roundId),
        { timeout: 20000 },
      );
      if (alerts.length)
        await this.audit.record({
          userId,
          action: 'cormier.stock_alert',
          entity: 'CormierRound',
          entityId: roundId,
          metadata: { alerts: alerts as unknown as Prisma.InputJsonValue },
        });
      return alerts;
    } catch (e) {
      // Never lose a sale for a stock problem: record it and let the close pass retry.
      this.log.error(`Stock deduction failed for round ${roundId}: ${e}`);
      await this.audit.record({
        userId,
        action: 'cormier.stock_failed',
        entity: 'CormierRound',
        entityId: roundId,
        metadata: { error: String(e).slice(0, 300) },
      });
      return [{ kind: 'SHORT', item: 'Déduction du stock à reprendre' }];
    }
  }

  async consumeRoundTx(
    tx: Tx,
    userId: string,
    branchId: string,
    roundId: string,
  ): Promise<StockAlert[]> {
    await tx.$queryRaw`SELECT id FROM cormier_rounds WHERE id = ${roundId} FOR UPDATE`;
    const round = await tx.cormierRound.findUnique({ where: { id: roundId } });
    if (!round?.orderId || round.hold || !round.orderItemIds.length) return [];
    const done = new Set(
      (
        await tx.cormierStockUsage.findMany({
          where: { roundId },
          select: { orderItemId: true },
        })
      ).map((u) => u.orderItemId),
    );
    const lines = await tx.orderItem.findMany({
      where: {
        id: { in: round.orderItemIds.filter((id) => !done.has(id)) },
        status: { not: 'CANCELLED' },
      },
      include: { menuItem: { include: { station: true } } },
    });
    if (!lines.length) return [];
    const places = await tx.stockLocation.findMany({
      where: { branchId, isActive: true },
    });
    const placeOf = (name?: string | null) =>
      name
        ? places.find(
            (p) => p.name.trim().toLowerCase() === name.trim().toLowerCase(),
          )
        : undefined;
    const alerts: StockAlert[] = [];
    // Lines in a stable order so two sends lock ingredients the same way.
    for (const line of lines.sort((a, b) => a.id.localeCompare(b.id))) {
      // Comped lines are consumed like any other (the product was served).
      const plan = await this.inventory.planFor(tx, [
        { menuItemId: line.menuItemId, quantity: 1 },
      ]);
      for (const s of plan.skipped)
        alerts.push({ kind: 'NO_RECIPE', item: s.name });
      if (!plan.needs.size) continue;
      const station = line.menuItem?.station?.name;
      const place = placeOf(station);
      if (!place)
        alerts.push({
          kind: 'NO_PLACE',
          item: line.nameSnapshot,
          place: station ?? '—',
        });
      for (const [ingredientId, perUnit] of [...plan.needs].sort(([a], [b]) =>
        a.localeCompare(b),
      )) {
        const qty = r3(perUnit * line.quantity);
        if (qty <= 0) continue;
        const portions = await this.stock.consumeStock(
          tx,
          branchId,
          ingredientId,
          qty,
          {
            type: 'CONSUMPTION',
            note: `Cormier CMD-${round.number}`,
            userId,
            allowNegative: true,
            orderId: round.orderId,
            refs: place ? { locationId: place.id } : {},
          },
        );
        const value = portions.reduce((s, p) => s + p.quantity * p.unitCost, 0);
        const ing = await tx.ingredient.findUniqueOrThrow({
          where: { id: ingredientId },
        });
        const unitCost =
          qty > 0 && value > 0 ? value / qty : Number(ing.costPerUnit);
        if (place) {
          const level = await tx.stockLevel.upsert({
            where: {
              ingredientId_locationId: { ingredientId, locationId: place.id },
            },
            create: { ingredientId, locationId: place.id, quantity: Dec(-qty) },
            update: { quantity: { decrement: qty } },
          });
          if (Dec(level.quantity).isNegative())
            alerts.push({ kind: 'SHORT', item: ing.name, place: place.name });
        }
        await tx.cormierStockUsage.create({
          data: {
            branchId,
            roundId,
            orderId: round.orderId,
            orderItemId: line.id,
            menuItemId: line.menuItemId,
            ingredientId,
            locationId: place?.id ?? null,
            perUnit,
            quantity: qty,
            unitCost,
            createdById: userId,
          },
        });
      }
    }
    // One alert per item and place.
    return alerts.filter(
      (a, i) =>
        alerts.findIndex(
          (b) => b.kind === a.kind && b.item === a.item && b.place === a.place,
        ) === i,
    );
  }

  // Usage rows of a sent line; a line split off later (partial void, courtesy,
  // transfer) falls back to the sent line of the same product on the order.
  private async usageFor(tx: Tx, orderItemId: string) {
    const rows = await tx.cormierStockUsage.findMany({
      where: { orderItemId },
      orderBy: { ingredientId: 'asc' },
    });
    if (rows.length) return rows;
    const line = await tx.orderItem.findUnique({ where: { id: orderItemId } });
    if (!line) return [];
    return (
      await tx.cormierStockUsage.findMany({
        where: { orderId: line.orderId, menuItemId: line.menuItemId },
        orderBy: [{ createdAt: 'asc' }, { ingredientId: 'asc' }],
      })
    ).filter((u) => Number(u.returned) < Number(u.quantity));
  }

  // Void after preparation, product thrown away (D-022): what the sale took is
  // recorded as a loss. Nothing more leaves the stock.
  async voidWaste(
    tx: Tx,
    userId: string,
    branchId: string,
    voidId: string,
    orderItemId: string,
    qty: number,
    reason: string,
  ) {
    const rows = await this.usageFor(tx, orderItemId);
    const seen = new Set<string>();
    for (const u of rows) {
      if (seen.has(u.ingredientId)) continue;
      seen.add(u.ingredientId);
      const q = r3(
        Math.min(
          Number(u.perUnit) * qty,
          Number(u.quantity) - Number(u.returned),
        ),
      );
      if (q <= 0) continue;
      const round = await tx.cormierRound.findUnique({
        where: { id: u.roundId },
        select: { number: true },
      });
      await tx.cormierWaste.create({
        data: {
          branchId,
          ingredientId: u.ingredientId,
          locationId: u.locationId,
          quantity: q,
          unitCost: u.unitCost,
          reason: `Void CMD-${round?.number ?? ''} · ${reason}`,
          alreadyDeducted: true,
          voidId,
          orderNumber: round?.number ?? null,
          createdById: userId,
        },
      });
    }
  }

  // Void before the kitchen started: the ingredients go back to their place.
  // `orderItemId` is the line that was sent (the original, before any split).
  async returnLine(
    tx: Tx,
    userId: string,
    branchId: string,
    orderItemId: string,
    qty: number,
  ) {
    const rows = await this.usageFor(tx, orderItemId);
    for (const u of rows) {
      const back = r3(
        Math.min(
          Number(u.perUnit) * qty,
          Number(u.quantity) - Number(u.returned),
        ),
      );
      if (back <= 0) continue;
      const restored = await this.stock.restoreStock(
        tx,
        branchId,
        u.ingredientId,
        back,
        {
          userId,
          orderId: u.orderId,
          note: 'Cormier : annulé avant préparation',
        },
      );
      if (restored <= 0) continue;
      await tx.cormierStockUsage.update({
        where: { id: u.id },
        data: { returned: { increment: restored } },
      });
      if (u.locationId)
        await tx.stockLevel.upsert({
          where: {
            ingredientId_locationId: {
              ingredientId: u.ingredientId,
              locationId: u.locationId,
            },
          },
          create: {
            ingredientId: u.ingredientId,
            locationId: u.locationId,
            quantity: restored,
          },
          update: { quantity: { increment: restored } },
        });
    }
  }

  // Stock screens of the prototype (Stock, Mouvements, Déductions ventes) and
  // the recipe lines (R). Costs only for managers (inventory or finance).
  async view(user: SessionUser, branchId: string) {
    const cost =
      user.permissions.includes('inventory.manage') ||
      user.permissions.includes('reports.financial.view');
    const since = new Date(Date.now() - 36 * 3600 * 1000);
    const [places, items, levels, menu, moves, usage, transfers] =
      await Promise.all([
        this.prisma.stockLocation.findMany({
          where: { branchId, isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        }),
        this.prisma.ingredient.findMany({
          where: { branchId, isActive: true },
          orderBy: { name: 'asc' },
        }),
        this.prisma.stockLevel.findMany({
          where: { location: { branchId } },
        }),
        this.prisma.menuItem.findMany({
          where: { branchId, inventoryTracking: { not: 'NONE' } },
          include: { recipeLines: true },
        }),
        this.prisma.stockMovement.findMany({
          where: {
            branchId,
            createdAt: { gte: since },
            type: { not: 'CONSUMPTION' },
          },
          include: { createdBy: { select: { name: true } }, ingredient: true },
          orderBy: { createdAt: 'desc' },
          take: 200,
        }),
        this.prisma.cormierStockUsage.findMany({
          where: { branchId, createdAt: { gte: since } },
          orderBy: { createdAt: 'desc' },
          take: 500,
        }),
        this.prisma.locationTransfer.findMany({
          where: { branchId, createdAt: { gte: since } },
          orderBy: { createdAt: 'desc' },
          take: 200,
        }),
      ]);
    const placeName = new Map(places.map((p) => [p.id, p.name]));
    const ingBy = new Map(items.map((i) => [i.id, i]));
    const rows: Record<string, unknown>[] = [];
    for (const i of items) {
      const mine = levels.filter(
        (l) => l.ingredientId === i.id && placeName.has(l.locationId),
      );
      const placed = mine.reduce((s, l) => s.plus(l.quantity), Dec(0));
      const unplaced = Dec(i.currentStock).minus(placed);
      const home =
        mine.find((l) => placeName.get(l.locationId) === i.storageLocation) ??
        mine[0];
      const entries: [string, Prisma.Decimal][] = mine.map((l) => [
        placeName.get(l.locationId)!,
        l.quantity,
      ]);
      if (!unplaced.isZero() || !entries.length)
        entries.push([UNPLACED, unplaced]);
      const homeName = home ? placeName.get(home.locationId) : UNPLACED;
      entries.sort(([a], [b]) =>
        a === homeName ? -1 : b === homeName ? 1 : 0,
      );
      entries.forEach(([loc, q], k) =>
        rows.push({
          id: k === 0 ? i.id : `${i.id}@${loc}`,
          ...(k === 0 ? {} : { sku: i.id }),
          n: i.name,
          u: UNIT_LABEL[i.unit] ?? i.unit,
          stock: Number(q),
          min: k === 0 ? Number(i.reorderLevel) : 0,
          cost: cost ? Number(i.costPerUnit) : 0,
          loc,
          ...(i.kind === 'PREPARED' ? { prepared: true } : {}),
        }),
      );
    }
    const recipes: Record<string, [string, number][]> = {};
    for (const m of menu) {
      if (m.inventoryTracking === 'DIRECT' && m.stockIngredientId)
        recipes[m.id] = [[m.stockIngredientId, Number(m.stockQuantityPerSale)]];
      else if (m.recipeLines.length)
        recipes[m.id] = m.recipeLines.map((l) => [
          l.ingredientId,
          Number(l.quantity),
        ]);
    }
    const rounds = await this.prisma.cormierRound.findMany({
      where: { id: { in: [...new Set(usage.map((u) => u.roundId))] } },
      select: { id: true, number: true, createdById: true, sentAt: true },
    });
    const roundBy = new Map(rounds.map((r) => [r.id, r]));
    const names = new Map(
      (
        await this.prisma.menuItem.findMany({
          where: { id: { in: [...new Set(usage.map((u) => u.menuItemId))] } },
          select: { id: true, name: true },
        })
      ).map((m) => [m.id, m.name]),
    );
    const users = new Map(
      (
        await this.prisma.user.findMany({
          where: {
            id: {
              in: [
                ...new Set([
                  ...usage.map((u) => u.createdById),
                  ...transfers.map((t) => t.createdById),
                ]),
              ],
            },
          },
          select: { id: true, name: true },
        })
      ).map((u) => [u.id, u.name]),
    );
    const deductions = usage.map((u) => {
      const ing = ingBy.get(u.ingredientId);
      const q = r3(Number(u.quantity) - Number(u.returned));
      return {
        t: hm(u.createdAt),
        no: roundBy.get(u.roundId)?.number ?? 0,
        p: names.get(u.menuItemId) ?? '',
        i: ing?.name ?? '',
        q,
        u: ing ? (UNIT_LABEL[ing.unit] ?? ing.unit) : '',
        loc: (u.locationId && placeName.get(u.locationId)) || UNPLACED,
        v: cost ? Math.round(q * Number(u.unitCost) * 100) / 100 : 0,
      };
    });
    // One "Consommation" line per sent round, like the prototype.
    const perRound = new Map<string, typeof usage>();
    for (const u of usage)
      perRound.set(u.roundId, [...(perRound.get(u.roundId) ?? []), u]);
    const movements = [
      ...moves.map((m) => ({
        at: m.createdAt,
        t: hm(m.createdAt),
        type: MOVE_LABEL[m.type] ?? m.type,
        ref: m.note ?? '',
        it: `${m.ingredient.name} ${Number(m.quantity) > 0 ? '+' : ''}${Number(m.quantity)} ${UNIT_LABEL[m.ingredient.unit] ?? ''}${m.locationId && placeName.get(m.locationId) ? ' · ' + placeName.get(m.locationId) : ''}`,
        u: m.createdBy?.name ?? '',
      })),
      ...transfers.map((t) => {
        const ing = ingBy.get(t.ingredientId);
        return {
          at: t.createdAt,
          t: hm(t.createdAt),
          type: 'Transfert',
          ref: t.note ?? '',
          it: `${ing?.name ?? ''} ${Number(t.quantity)} ${ing ? (UNIT_LABEL[ing.unit] ?? '') : ''} · ${(t.fromLocationId && placeName.get(t.fromLocationId)) || UNPLACED} → ${placeName.get(t.toLocationId) ?? ''}`,
          u: users.get(t.createdById) ?? '',
        };
      }),
      ...[...perRound.entries()].map(([rid, us]) => {
        const r = roundBy.get(rid);
        const products = [...new Set(us.map((u) => names.get(u.menuItemId)))];
        return {
          at: us[us.length - 1].createdAt,
          t: hm(us[us.length - 1].createdAt),
          type: 'Consommation',
          ref: `CMD-${r?.number ?? ''}`,
          it: `Déduction automatique · ${products.join(', ')}`,
          u: (r && users.get(r.createdById)) ?? '',
        };
      }),
    ]
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .map((m) => ({ t: m.t, type: m.type, ref: m.ref, it: m.it, u: m.u }));
    return {
      places: places.map((p) => p.name),
      items: rows,
      recipes,
      movements,
      deductions,
      cost,
    };
  }
}
