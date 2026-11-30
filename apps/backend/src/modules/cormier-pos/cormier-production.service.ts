import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  ProductionDto,
  SessionUser,
  StockRuleDto,
} from '@nodedr-restaurant/types';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { StockService } from '../inventory/stock.service';

type Tx = Prisma.TransactionClient;
const Dec = (v: Prisma.Decimal.Value) => new Prisma.Decimal(v);
const r3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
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
const TYPE_OF: Record<string, 'recipe' | 'direct' | 'none'> = {
  RECIPE: 'recipe',
  DIRECT: 'direct',
  NONE: 'none',
};
const hm = (d: Date) =>
  d.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Port-au-Prince',
  });
const dayKey = (d: Date) =>
  d.toLocaleDateString('fr-CA', { timeZone: 'America/Port-au-Prince' });
const ddmm = (d: Date) =>
  d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'UTC',
  });

// Cormier RMS étape 4c (D-023): what a sale takes (stock rule of a menu item:
// recipe, direct item or no stock) and production lots of prepared items
// (sauces, marinades, juices…). A sale of a dish using a prepared item takes
// the prepared item, never its raw inputs again: no double deduction.
@Injectable()
export class CormierProductionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly stock: StockService,
  ) {}

  private ruleOf(m: {
    inventoryTracking: string;
    stockIngredientId: string | null;
    stockQuantityPerSale: Prisma.Decimal;
    recipeLines: { ingredientId: string; quantity: Prisma.Decimal }[];
  }) {
    const type = TYPE_OF[m.inventoryTracking] ?? 'none';
    const lines: [string, number][] =
      type === 'direct' && m.stockIngredientId
        ? [[m.stockIngredientId, Number(m.stockQuantityPerSale)]]
        : type === 'recipe'
          ? m.recipeLines.map((l) => [l.ingredientId, Number(l.quantity)])
          : [];
    return { type, lines };
  }

  async setRule(
    user: SessionUser,
    branchId: string,
    menuItemId: string,
    dto: StockRuleDto,
  ) {
    if (!user.permissions.includes('menu.price'))
      throw new ForbiddenException('Permission menu.price required');
    if (dto.type === 'recipe' && !dto.lines.length)
      throw new BadRequestException('A recipe needs at least one ingredient');
    if (dto.type === 'direct' && dto.lines.length !== 1)
      throw new BadRequestException(
        'A direct item takes exactly one stock item',
      );
    if (dto.type === 'none' && dto.lines.length)
      throw new BadRequestException('No stock: no ingredient');
    const ids = dto.lines.map(([id]) => id);
    if (new Set(ids).size !== ids.length)
      throw new BadRequestException('Each ingredient once');
    const { before, after } = await this.prisma.$transaction(async (tx) => {
      const m = await tx.menuItem.findFirst({
        where: { id: menuItemId, branchId },
        include: { recipeLines: true },
      });
      if (!m) throw new NotFoundException('Menu item not found');
      const found = await tx.ingredient.count({
        where: { id: { in: ids }, branchId, isActive: true },
      });
      if (found !== ids.length)
        throw new NotFoundException('Stock item not found');
      const before = this.ruleOf(m);
      await tx.recipeIngredient.deleteMany({ where: { menuItemId } });
      if (dto.type === 'recipe')
        await tx.recipeIngredient.createMany({
          data: dto.lines.map(([ingredientId, quantity]) => ({
            menuItemId,
            ingredientId,
            quantity,
          })),
        });
      await tx.menuItem.update({
        where: { id: menuItemId },
        data: {
          inventoryTracking:
            dto.type === 'recipe'
              ? 'RECIPE'
              : dto.type === 'direct'
                ? 'DIRECT'
                : 'NONE',
          stockIngredientId: dto.type === 'direct' ? dto.lines[0][0] : null,
          stockQuantityPerSale: dto.type === 'direct' ? dto.lines[0][1] : 0,
        },
      });
      return { before, after: { type: dto.type, lines: dto.lines } };
    });
    // The audit keeps every version of the rule (who, when, before, after, why).
    await this.audit.record({
      userId: user.id,
      action: 'cormier.stock_rule',
      entity: 'MenuItem',
      entityId: menuItemId,
      metadata: { before, after, reason: dto.reason },
    });
    return { menuItemId, ...after };
  }

  async produce(user: SessionUser, branchId: string, dto: ProductionDto) {
    if (
      !user.permissions.some((p) =>
        ['production.record', 'inventory.manage'].includes(p),
      )
    )
      throw new ForbiddenException('Permission production.record required');
    const dup = await this.prisma.cormierProductionLot.findUnique({
      where: {
        branchId_clientRequestId: {
          branchId,
          clientRequestId: dto.clientRequestId,
        },
      },
    });
    if (dup)
      return {
        id: dup.id,
        no: `PR-${String(dup.number).padStart(4, '0')}`,
        duplicate: true,
      };
    const lot = await this.prisma.$transaction(
      async (tx) => {
        const out = await tx.ingredient.findFirst({
          where: { id: dto.ingredientId, branchId, kind: 'PREPARED' },
          include: { preparation: { include: { lines: true } } },
        });
        if (!out?.preparation?.lines.length)
          throw new NotFoundException('No preparation formula for this item');
        const place = out.storageLocation
          ? await tx.stockLocation.findFirst({
              where: { branchId, name: out.storageLocation, isActive: true },
            })
          : null;
        const batch = Number(out.preparation.batchOutputQty) || 1;
        const inputs: {
          ingredientId: string;
          quantity: number;
          unitCost: number;
          value: number;
        }[] = [];
        for (const l of [...out.preparation.lines].sort((a, b) =>
          a.ingredientId.localeCompare(b.ingredientId),
        )) {
          const q = r3((Number(l.quantity) / batch) * dto.quantity);
          if (q <= 0) continue;
          const ing = await this.lock(tx, l.ingredientId);
          const have = place
            ? await this.levelAt(tx, ing.id, place.id)
            : Number(ing.currentStock);
          if (have < q - 1e-9)
            throw new ConflictException({
              code: 'STOCK_SHORT',
              message: `${ing.name}: ${have} ${UNIT[ing.unit] ?? ''} at ${place?.name ?? 'stock'}, ${q} needed`,
            });
          const portions = await this.stock.consumeStock(
            tx,
            branchId,
            ing.id,
            q,
            {
              type: 'PRODUCTION_USE',
              note: 'Cormier production',
              userId: user.id,
              allowNegative: true,
              refs: place ? { locationId: place.id } : {},
            },
          );
          if (place) await this.moveLevel(tx, ing.id, place.id, -q);
          const value = portions.reduce(
            (s, p) => s + p.quantity * p.unitCost,
            0,
          );
          const unitCost = value > 0 ? value / q : Number(ing.costPerUnit);
          inputs.push({
            ingredientId: ing.id,
            quantity: q,
            unitCost,
            value: r2(q * unitCost),
          });
        }
        const total = r2(inputs.reduce((s, i) => s + i.value, 0));
        // The prepared item enters at the cost of its inputs (weighted average).
        const cur = await this.lock(tx, out.id);
        const stockNow = Number(cur.currentStock);
        const newTotal = r3(stockNow + dto.quantity);
        const avg =
          newTotal > 0 && stockNow > 0
            ? (stockNow * Number(cur.costPerUnit) + total) / newTotal
            : total / dto.quantity;
        await tx.ingredient.update({
          where: { id: out.id },
          data: {
            currentStock: newTotal,
            costPerUnit: Dec(avg).toDecimalPlaces(4),
          },
        });
        if (place) await this.moveLevel(tx, out.id, place.id, dto.quantity);
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`cormier:production:${branchId}`}))`;
        const last = await tx.cormierProductionLot.aggregate({
          where: { branchId },
          _max: { number: true },
        });
        const number = (last._max.number ?? 0) + 1;
        await tx.stockMovement.create({
          data: {
            branchId,
            ingredientId: out.id,
            type: 'PRODUCTION',
            quantity: dto.quantity,
            note: `PR-${String(number).padStart(4, '0')}`,
            locationId: place?.id ?? null,
            createdById: user.id,
          },
        });
        return tx.cormierProductionLot.create({
          data: {
            branchId,
            number,
            ingredientId: out.id,
            locationId: place?.id ?? null,
            quantity: dto.quantity,
            totalCost: total,
            unitCost: total / dto.quantity,
            expiry: new Date(`${dto.expiry}T00:00:00Z`),
            inputs: inputs,
            clientRequestId: dto.clientRequestId,
            createdById: user.id,
          },
        });
      },
      { timeout: 20000 },
    );
    const no = `PR-${String(lot.number).padStart(4, '0')}`;
    await this.audit.record({
      userId: user.id,
      action: 'cormier.production',
      entity: 'CormierProductionLot',
      entityId: lot.id,
      metadata: {
        no,
        ingredientId: dto.ingredientId,
        quantity: dto.quantity,
        expiry: dto.expiry,
        total: Number(lot.totalCost),
      },
    });
    const seeCost = user.permissions.some((p) =>
      ['inventory.manage', 'reports.financial.view'].includes(p),
    );
    return { id: lot.id, no, total: seeCost ? Number(lot.totalCost) : 0 };
  }

  private async lock(tx: Tx, id: string) {
    await tx.$queryRaw`SELECT id FROM ingredients WHERE id = ${id} FOR UPDATE`;
    return tx.ingredient.findUniqueOrThrow({ where: { id } });
  }

  private async levelAt(tx: Tx, ingredientId: string, locationId: string) {
    const l = await tx.stockLevel.findUnique({
      where: { ingredientId_locationId: { ingredientId, locationId } },
    });
    return Number(l?.quantity ?? 0);
  }

  private moveLevel(
    tx: Tx,
    ingredientId: string,
    locationId: string,
    delta: number,
  ) {
    return tx.stockLevel.upsert({
      where: { ingredientId_locationId: { ingredientId, locationId } },
      create: { ingredientId, locationId, quantity: delta },
      update: { quantity: { increment: delta } },
    });
  }

  // Stock rules of the menu, today's preparations and the production history.
  async view(branchId: string, cost: boolean) {
    const today = dayKey(new Date());
    const since = new Date(Date.now() - 36 * 3600 * 1000);
    const [menu, preps, lots] = await Promise.all([
      this.prisma.menuItem.findMany({
        where: { branchId, isActive: true },
        select: { id: true, inventoryTracking: true },
      }),
      this.prisma.preparation.findMany({
        where: { branchId, outputIngredient: { isActive: true } },
        include: { outputIngredient: true, lines: true },
      }),
      this.prisma.cormierProductionLot.findMany({
        where: { branchId, createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);
    const rules = Object.fromEntries(
      menu.map((m) => [m.id, TYPE_OF[m.inventoryTracking] ?? 'none']),
    );
    const outIds = preps.map((p) => p.outputIngredientId);
    const todayLots = lots.filter((l) => dayKey(l.createdAt) === today);
    const [used, waste] = await Promise.all([
      this.prisma.cormierStockUsage.findMany({
        where: {
          branchId,
          ingredientId: { in: outIds },
          createdAt: { gte: since },
        },
      }),
      this.prisma.cormierWaste.findMany({
        where: {
          branchId,
          ingredientId: { in: outIds },
          createdAt: { gte: since },
        },
      }),
    ]);
    const sum = <T extends { createdAt: Date }>(
      rows: T[],
      id: string,
      k: (r: T) => string,
      q: (r: T) => number,
    ) =>
      r3(
        rows
          .filter((r) => k(r) === id && dayKey(r.createdAt) === today)
          .reduce((s, r) => s + q(r), 0),
      );
    const preparations = preps
      .sort((a, b) =>
        a.outputIngredient.name.localeCompare(b.outputIngredient.name),
      )
      .map((p) => {
        const id = p.outputIngredientId;
        const batch = Number(p.batchOutputQty) || 1;
        const last = lots.find((l) => l.ingredientId === id);
        return {
          id,
          n: p.outputIngredient.name,
          u: UNIT[p.outputIngredient.unit] ?? p.outputIngredient.unit,
          plan: Number(p.outputIngredient.parLevel ?? 0),
          done: sum(
            todayLots,
            id,
            (r) => r.ingredientId,
            (r) => Number(r.quantity),
          ),
          used: sum(
            used,
            id,
            (r) => r.ingredientId,
            (r) => Number(r.quantity) - Number(r.returned),
          ),
          waste: sum(
            waste,
            id,
            (r) => r.ingredientId,
            (r) => Number(r.quantity),
          ),
          exp: last ? ddmm(last.expiry) : '—',
          ing: p.lines.map(
            (l) =>
              [l.ingredientId, r3(Number(l.quantity) / batch)] as [
                string,
                number,
              ],
          ),
        };
      });
    const ingIds = [
      ...new Set(
        lots.flatMap((l) => [
          l.ingredientId,
          ...((l.inputs as { ingredientId: string }[]) ?? []).map(
            (i) => i.ingredientId,
          ),
        ]),
      ),
    ];
    const ings = new Map(
      (
        await this.prisma.ingredient.findMany({
          where: { id: { in: ingIds } },
          select: { id: true, name: true, unit: true },
        })
      ).map((i) => [i.id, i]),
    );
    const names = new Map(
      (
        await this.prisma.user.findMany({
          where: { id: { in: [...new Set(lots.map((l) => l.createdById))] } },
          select: { id: true, name: true },
        })
      ).map((u) => [u.id, u.name]),
    );
    const prodlog = lots.map((l) => {
      const o = ings.get(l.ingredientId);
      return {
        no: `PR-${String(l.number).padStart(4, '0')}`,
        t: `${l.createdAt.toLocaleDateString('fr-FR', { timeZone: 'America/Port-au-Prince' })} ${hm(l.createdAt)}`,
        name: o?.name ?? '',
        quantity: Number(l.quantity),
        unit: o ? (UNIT[o.unit] ?? o.unit) : '',
        total: cost ? Number(l.totalCost) : 0,
        unitCost: cost ? Number(l.unitCost) : 0,
        expiry: ddmm(l.expiry),
        inputs: (
          (l.inputs as {
            ingredientId: string;
            quantity: number;
            unitCost: number;
            value: number;
          }[]) ?? []
        ).map((i) => {
          const g = ings.get(i.ingredientId);
          return {
            id: i.ingredientId,
            name: g?.name ?? '',
            quantity: i.quantity,
            unit: g ? (UNIT[g.unit] ?? g.unit) : '',
            unitCost: cost ? i.unitCost : 0,
            value: cost ? i.value : 0,
          };
        }),
        actor: names.get(l.createdById) ?? '',
      };
    });
    return { rules, preparations, prodlog };
  }
}
