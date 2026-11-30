import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  SessionUser,
  TransformRejectDto,
  TransformRunDto,
  TransformSettingsDto,
  TransformValidateDto,
} from '@nodedr-restaurant/types';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { StockService } from '../inventory/stock.service';
import { CormierVoidService } from './cormier-void.service';
import { buildTransformPlan, type TrRecipe } from './transform-plan';

type Tx = Prisma.TransactionClient;
type OutDef = [string, number, number];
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
const MESSAGES: Record<string, string> = {
  INVALID_QUANTITY: 'Invalid raw quantity',
  STOCK_SHORT: 'Not enough raw stock at the place',
  INVALID_AMOUNTS: 'Invalid obtained quantities',
  NOTHING_USABLE: 'Nothing usable: declare a loss instead',
  OUTPUT_EXCEEDS_INPUT: 'Outputs exceed the raw weight',
  NO_COST_KEY: 'No cost key for the obtained items',
};
const has = (u: SessionUser, ...p: string[]) =>
  p.some((x) => u.permissions.includes(x));
const fail = (code: string, message = MESSAGES[code] ?? code) =>
  new ConflictException({ code, message });
const r3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;
const no = (n: number) => `TR-${String(n).padStart(4, '0')}`;
const stamp = (d: Date) =>
  `${d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', timeZone: 'America/Port-au-Prince' })} ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Port-au-Prince' })}`;

// Cormier RMS étape 4e (D-025): transformations of raw items (whole fish →
// fillets + trimmings). Entered by one person, validated by another; the
// stock only moves at validation. A yield out of tolerance needs a reason and a
// manager (stock.approve). The raw cost is split over the outputs by their cost
// key; the normal loss is absorbed by the outputs (no second deduction).
@Injectable()
export class CormierTransformService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly stock: StockService,
    private readonly voids: CormierVoidService,
  ) {}

  private async recipeOf(
    tx: Tx | PrismaService,
    t: {
      sourceId: string;
      outputs: Prisma.JsonValue;
      tolerance: Prisma.Decimal;
    },
  ) {
    const outs = t.outputs as OutDef[];
    const ings = await tx.ingredient.findMany({
      where: { id: { in: [t.sourceId, ...outs.map((o) => o[0])] } },
      select: { id: true, name: true, unit: true, costPerUnit: true },
    });
    const by = new Map(ings.map((i) => [i.id, i]));
    const src = by.get(t.sourceId);
    if (!src || outs.some((o) => !by.has(o[0])))
      throw new NotFoundException('Stock item of the transformation not found');
    const recipe: TrRecipe = {
      sourceUnit: src.unit,
      tolerance: Number(t.tolerance),
      outputs: outs.map(([id, y, w]) => ({
        id,
        unit: by.get(id)!.unit,
        yield: y,
        weight: w,
        name: by.get(id)!.name,
      })),
    };
    return { recipe, src, by };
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
    d: number,
  ) {
    return tx.stockLevel.upsert({
      where: { ingredientId_locationId: { ingredientId, locationId } },
      create: { ingredientId, locationId, quantity: d },
      update: { quantity: { increment: d } },
    });
  }

  private canEnter(u: SessionUser, place?: string | null) {
    // The bar may transform its own products (lime, passion fruit…).
    return (
      has(u, 'production.record', 'inventory.manage') ||
      (has(u, 'stock.request') && place === 'Bar')
    );
  }

  async submit(
    user: SessionUser,
    branchId: string,
    transformationId: string,
    dto: TransformRunDto,
  ) {
    const dup = await this.prisma.cormierTransformationRun.findUnique({
      where: {
        branchId_clientRequestId: {
          branchId,
          clientRequestId: dto.clientRequestId,
        },
      },
    });
    if (dup) return { id: dup.id, no: no(dup.number), duplicate: true };
    const run = await this.prisma.$transaction(async (tx) => {
      const t = await tx.cormierTransformation.findFirst({
        where: { id: transformationId, branchId, isActive: true },
      });
      if (!t?.locationId)
        throw new NotFoundException('Transformation not found');
      const place = await tx.stockLocation.findUniqueOrThrow({
        where: { id: t.locationId },
      });
      if (!this.canEnter(user, place.name))
        throw new ForbiddenException('Transformation right required');
      await tx.$queryRaw`SELECT id FROM ingredients WHERE id = ${t.sourceId} FOR UPDATE`;
      const { recipe, src } = await this.recipeOf(tx, t);
      // Raw already entered but not validated, or prepared for a store request, is not available.
      const [pending, prepared] = await Promise.all([
        tx.cormierTransformationRun.findMany({
          where: { branchId, status: 'Pending' },
          select: { quantity: true, recipe: true },
        }),
        tx.cormierStockRequest.aggregate({
          where: {
            branchId,
            status: 'Preparing',
            ingredientId: t.sourceId,
            fromLocationId: t.locationId,
          },
          _sum: { quantity: true },
        }),
      ]);
      const held = pending
        .filter((p) => (p.recipe as { src: string }).src === t.sourceId)
        .reduce((s, p) => s + Number(p.quantity), 0);
      const available = r3(
        (await this.levelAt(tx, t.sourceId, t.locationId)) -
          held -
          Number(prepared._sum.quantity ?? 0),
      );
      const plan = buildTransformPlan(
        recipe,
        dto.quantity,
        dto.amounts,
        available,
        Number(src.costPerUnit ?? 0),
      );
      if ('error' in plan) throw fail(plan.error);
      if (plan.outOfTolerance && !dto.reason?.trim())
        throw fail(
          'REASON_REQUIRED',
          'Yield out of tolerance: reason required',
        );
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`cormier:transform:${branchId}`}))`;
      const last = await tx.cormierTransformationRun.aggregate({
        where: { branchId },
        _max: { number: true },
      });
      return tx.cormierTransformationRun.create({
        data: {
          branchId,
          number: Math.max(last._max.number ?? 0, 33) + 1,
          transformationId: t.id,
          quantity: dto.quantity,
          amounts: dto.amounts,
          reason: dto.reason?.trim() || null,
          recipe: this.snapshot(t, place.name),
          status: 'Pending',
          clientRequestId: dto.clientRequestId,
          createdById: user.id,
        },
      });
    });
    await this.audit.record({
      userId: user.id,
      action: 'cormier.transform_entered',
      entity: 'CormierTransformationRun',
      entityId: run.id,
      metadata: {
        no: no(run.number),
        quantity: dto.quantity,
        amounts: dto.amounts,
      },
    });
    return { id: run.id, no: no(run.number) };
  }

  private snapshot(
    t: {
      id: string;
      code: string;
      name: string;
      sourceId: string;
      outputs: Prisma.JsonValue;
      tolerance: Prisma.Decimal;
      toleranceSet: boolean;
      maxHours: number;
      lastYield: Prisma.Decimal | null;
    },
    place: string,
  ) {
    return {
      id: t.id,
      code: t.code,
      n: t.name,
      src: t.sourceId,
      outs: t.outputs,
      last: t.lastYield ? Number(t.lastYield) : null,
      loc: place,
      maxH: t.maxHours,
      tol: Number(t.tolerance),
      tolChecked: t.toleranceSet,
    };
  }

  async validate(
    user: SessionUser,
    branchId: string,
    runId: string,
    dto: TransformValidateDto,
  ) {
    if (!has(user, 'stock.approve', 'production.post'))
      throw new ForbiddenException(
        'Validation reserved to a manager or the chef',
      );
    const res = await this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM cormier_transformation_runs WHERE id = ${runId} FOR UPDATE`;
        const run = await tx.cormierTransformationRun.findFirst({
          where: { id: runId, branchId },
        });
        if (!run) throw new NotFoundException('Transformation not found');
        if (run.status !== 'Pending')
          throw fail('ALREADY_DONE', `Already ${run.status}`);
        if (run.createdById === user.id)
          throw new ForbiddenException(
            'The person who entered it cannot validate it',
          );
        const snap = run.recipe as {
          src: string;
          outs: OutDef[];
          tol: number;
          n: string;
          id: string;
        };
        const t = await tx.cormierTransformation.findUniqueOrThrow({
          where: { id: run.transformationId },
        });
        if (!t.locationId)
          throw new NotFoundException('Transformation place missing');
        await tx.$queryRaw`SELECT id FROM ingredients WHERE id = ${snap.src} FOR UPDATE`;
        const { recipe, src, by } = await this.recipeOf(tx, {
          sourceId: snap.src,
          outputs: snap.outs,
          tolerance: new Prisma.Decimal(snap.tol),
        });
        const q = Number(run.quantity);
        const am = run.amounts as number[];
        const check = buildTransformPlan(
          recipe,
          q,
          am,
          await this.levelAt(tx, snap.src, t.locationId),
          Number(src.costPerUnit ?? 0),
        );
        if ('error' in check) throw fail(check.error);
        let approver = { id: user.id, mode: 'self' };
        if (check.outOfTolerance) {
          approver = await this.voids.approverFor(
            tx,
            user,
            branchId,
            { runId },
            dto.approval,
            'stock.approve',
          );
          if (approver.id === run.createdById)
            throw new ForbiddenException('Another manager must approve');
        }
        // Raw leaves the place at its stock value; the outputs share it.
        const portions = await this.stock.consumeStock(
          tx,
          branchId,
          snap.src,
          q,
          {
            type: 'PRODUCTION_USE',
            note: no(run.number),
            userId: user.id,
            allowNegative: true,
            refs: { locationId: t.locationId },
          },
        );
        await this.moveLevel(tx, snap.src, t.locationId, -q);
        const value = portions.reduce((s, p) => s + p.quantity * p.unitCost, 0);
        const unitCost = value > 0 ? value / q : Number(src.costPerUnit ?? 0);
        const plan = buildTransformPlan(recipe, q, am, q, unitCost);
        if ('error' in plan) throw fail(plan.error);
        const outputs: Prisma.InputJsonObject[] = [];
        for (const o of plan.outputs) {
          await tx.$queryRaw`SELECT id FROM ingredients WHERE id = ${o.id} FOR UPDATE`;
          const it = await tx.ingredient.findUniqueOrThrow({
            where: { id: o.id },
          });
          const before = Number(it.currentStock);
          const after = r3(before + o.q);
          const costAfter =
            after > 0 && before > 0
              ? (before * Number(it.costPerUnit) + o.value) / after
              : o.unitCost;
          await tx.ingredient.update({
            where: { id: o.id },
            data: {
              currentStock: after,
              costPerUnit: new Prisma.Decimal(costAfter).toDecimalPlaces(4),
            },
          });
          await this.moveLevel(tx, o.id, t.locationId, o.q);
          await tx.stockMovement.create({
            data: {
              branchId,
              ingredientId: o.id,
              type: 'PRODUCTION',
              quantity: o.q,
              note: no(run.number),
              locationId: t.locationId,
              createdById: user.id,
            },
          });
          outputs.push({
            ...o,
            name: by.get(o.id)!.name,
            unit: UNIT[by.get(o.id)!.unit] ?? '',
            costAfter,
          });
        }
        if (plan.loss && plan.loss > 0)
          await tx.cormierWaste.create({
            data: {
              branchId,
              ingredientId: snap.src,
              locationId: t.locationId,
              quantity: plan.loss,
              unitCost: 0,
              reason: `Perte de transformation · ${no(run.number)} · coût inclus dans les sorties`,
              alreadyDeducted: true,
              createdById: user.id,
            },
          });
        await tx.cormierTransformation.update({
          where: { id: t.id },
          data: { lastYield: plan.real },
        });
        const lot = {
          source: {
            id: src.id,
            name: src.name,
            unit: UNIT[src.unit] ?? '',
            quantity: q,
            unitCost,
          },
          outputs,
          total: plan.total,
          real: plan.real,
          standard: plan.standard,
          gap: plan.gap,
          gapUnit: plan.gapUnit,
          loss: plan.loss,
        };
        await tx.cormierTransformationRun.update({
          where: { id: runId },
          data: {
            status: 'Validated',
            plan: lot,
            validatedById: approver.id,
            approvalMode: approver.mode,
            validatedAt: new Date(),
          },
        });
        return { number: run.number, lot, approver };
      },
      { timeout: 20000 },
    );
    await this.audit.record({
      userId: user.id,
      action: 'cormier.transform_validated',
      entity: 'CormierTransformationRun',
      entityId: runId,
      metadata: {
        no: no(res.number),
        real: res.lot.real,
        standard: res.lot.standard,
        gap: res.lot.gap,
        approvedById: res.approver.id,
        approvalMode: res.approver.mode,
      },
    });
    return {
      id: runId,
      no: no(res.number),
      real: res.lot.real,
      gap: res.lot.gap,
    };
  }

  async reject(
    user: SessionUser,
    branchId: string,
    runId: string,
    dto: TransformRejectDto,
  ) {
    if (!has(user, 'stock.approve', 'production.post'))
      throw new ForbiddenException('Reserved to a manager or the chef');
    const run = await this.prisma.cormierTransformationRun.findFirst({
      where: { id: runId, branchId },
    });
    if (!run) throw new NotFoundException('Transformation not found');
    if (run.createdById === user.id)
      throw new ForbiddenException(
        'The person who entered it cannot reject it',
      );
    const done = await this.prisma.cormierTransformationRun.updateMany({
      where: { id: runId, status: 'Pending' },
      data: {
        status: 'Rejected',
        rejectReason: dto.reason,
        validatedById: user.id,
        validatedAt: new Date(),
      },
    });
    if (!done.count) throw fail('ALREADY_DONE', 'Already processed');
    await this.audit.record({
      userId: user.id,
      action: 'cormier.transform_rejected',
      entity: 'CormierTransformationRun',
      entityId: runId,
      metadata: { no: no(run.number), reason: dto.reason },
    });
    return { id: runId, no: no(run.number) };
  }

  async settings(
    user: SessionUser,
    branchId: string,
    transformationId: string,
    dto: TransformSettingsDto,
  ) {
    if (!has(user, 'stock.approve', 'production.post'))
      throw new ForbiddenException('Reserved to a manager or the chef');
    const t = await this.prisma.cormierTransformation.findFirst({
      where: { id: transformationId, branchId },
    });
    if (!t) throw new NotFoundException('Transformation not found');
    const place = await this.prisma.stockLocation.findFirst({
      where: { branchId, name: dto.place, isActive: true },
    });
    if (!place) throw new BadRequestException('Unknown place');
    const before = {
      tolerance: Number(t.tolerance),
      maxHours: t.maxHours,
      locationId: t.locationId,
    };
    await this.prisma.cormierTransformation.update({
      where: { id: t.id },
      data: {
        tolerance: dto.tolerance,
        maxHours: dto.maxHours,
        locationId: place.id,
        toleranceSet: true,
      },
    });
    await this.audit.record({
      userId: user.id,
      action: 'cormier.transform_settings',
      entity: 'CormierTransformation',
      entityId: t.id,
      metadata: { before, after: { ...dto, locationId: place.id } },
    });
    return { id: t.id };
  }

  // Recipes (with hours the raw has been waiting), runs to validate, history.
  async view(branchId: string) {
    const since = new Date(Date.now() - 7 * 24 * 3600 * 1000);
    const [list, runs, places] = await Promise.all([
      this.prisma.cormierTransformation.findMany({
        where: { branchId, isActive: true },
        orderBy: { code: 'asc' },
      }),
      this.prisma.cormierTransformationRun.findMany({
        where: {
          branchId,
          OR: [
            { status: 'Pending' },
            { status: 'Validated', validatedAt: { gte: since } },
          ],
        },
        orderBy: { number: 'desc' },
        take: 100,
      }),
      this.prisma.stockLocation.findMany({ where: { branchId } }),
    ]);
    const placeName = new Map(places.map((p) => [p.id, p.name]));
    // Hours since the raw item last came in (opening, receipt, transfer, count surplus).
    const srcIds = [...new Set(list.map((t) => t.sourceId))];
    const [moves, transfers] = await Promise.all([
      this.prisma.stockMovement.groupBy({
        by: ['ingredientId'],
        where: { ingredientId: { in: srcIds }, quantity: { gt: 0 } },
        _max: { createdAt: true },
      }),
      this.prisma.locationTransfer.groupBy({
        by: ['ingredientId'],
        where: { ingredientId: { in: srcIds } },
        _max: { createdAt: true },
      }),
    ]);
    const lastIn = new Map<string, number>();
    for (const m of [...moves, ...transfers]) {
      const t = m._max.createdAt?.getTime() ?? 0;
      if (t > (lastIn.get(m.ingredientId) ?? 0)) lastIn.set(m.ingredientId, t);
    }
    const users = new Map(
      (
        await this.prisma.user.findMany({
          where: {
            id: {
              in: [
                ...new Set(
                  runs.flatMap(
                    (r) =>
                      [r.createdById, r.validatedById].filter(
                        Boolean,
                      ) as string[],
                  ),
                ),
              ],
            },
          },
          select: { id: true, name: true },
        })
      ).map((u) => [u.id, u.name]),
    );
    const transformations = list.map((t) => ({
      ...this.snapshot(t, (t.locationId && placeName.get(t.locationId)) || ''),
      rh: lastIn.get(t.sourceId)
        ? Math.max(0, Math.round((Date.now() - lastIn.get(t.sourceId)!) / 36e5))
        : 0,
    }));
    const pending = runs
      .filter((r) => r.status === 'Pending')
      .map((r) => ({
        id: r.id,
        no: no(r.number),
        xid: r.transformationId,
        q: Number(r.quantity),
        am: r.amounts as number[],
        by: users.get(r.createdById) ?? '',
        t: stamp(r.createdAt),
        mot: r.reason ?? '',
        recipe: r.recipe,
      }));
    const log = runs
      .filter((r) => r.status === 'Validated')
      .map((r) => ({
        id: r.id,
        no: no(r.number),
        t: stamp(r.validatedAt ?? r.createdAt),
        q: Number(r.quantity),
        by: `${users.get(r.createdById) ?? ''} · validé ${users.get(r.validatedById ?? '') ?? ''}`,
        mot: r.reason ?? '',
        recipe: r.recipe,
        lot: r.plan,
      }));
    // A validated yield far below standard warns the chef and the direction.
    const notices = log
      .filter((l) => {
        const p = l.lot as { gap: number } | null;
        const tol = (l.recipe as { tol: number }).tol;
        return p && p.gap < -tol;
      })
      .map((l) => ({
        id: `y-${l.id}`,
        kind: 'yield',
        no: l.no,
        name: (l.recipe as { n: string }).n,
      }));
    return {
      transformations,
      transformPending: pending,
      transformLog: log,
      yieldNotices: notices,
    };
  }
}
