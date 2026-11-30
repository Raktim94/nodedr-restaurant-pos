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
  StockCountDto,
  StockRequestCreateDto,
  StockRequestStepDto,
  StockWasteDto,
  VoidReviewDto,
} from '@nodedr-restaurant/types';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { StockService } from '../inventory/stock.service';
import { CormierStockService } from './cormier-stock.service';
import { CormierVoidService } from './cormier-void.service';

type Tx = Prisma.TransactionClient;
const Dec = (v: Prisma.Decimal.Value) => new Prisma.Decimal(v);
const r3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;
export const TRANSIT = 'En transit';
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
const hm = (d: Date) =>
  d.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Port-au-Prince',
  });
const has = (u: SessionUser, ...perms: string[]) =>
  perms.some((p) => u.permissions.includes(p));
const fail = (code: string, message: string) =>
  new ConflictException({ code, message });

// Cormier RMS étape 4b (D-022): the store's movements. Internal requests
// (approve → prepare → dispatch to « En transit » → receive), declared losses,
// validated counts and the review of voids after preparation. Places are NodeDR
// stock locations; StockLevel holds the quantity of each place, the item total
// (Ingredient.currentStock) only moves for losses and count adjustments.
@Injectable()
export class CormierStoreService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly stock: StockService,
    private readonly stockSvc: CormierStockService,
    private readonly voids: CormierVoidService,
  ) {}

  private async place(tx: Tx, branchId: string, name: string, create = false) {
    const p = await tx.stockLocation.findFirst({
      where: { branchId, name, isActive: true },
    });
    if (p) return p;
    if (!create) throw new NotFoundException(`Unknown stock place: ${name}`);
    return tx.stockLocation.create({ data: { branchId, name, sortOrder: 99 } });
  }

  private async level(tx: Tx, ingredientId: string, locationId: string) {
    await tx.$queryRaw`SELECT id FROM ingredients WHERE id = ${ingredientId} FOR UPDATE`;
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

  private async nextNumber(tx: Tx, branchId: string, kind: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`cormier:${kind}:${branchId}`}))`;
    const last =
      kind === 'request'
        ? await tx.cormierStockRequest.aggregate({
            where: { branchId },
            _max: { number: true },
          })
        : await tx.cormierStockCount.aggregate({
            where: { branchId },
            _max: { number: true },
          });
    return Math.max(last._max.number ?? 0, kind === 'request' ? 410 : 112) + 1;
  }

  // --- internal requests ---

  async createRequest(
    user: SessionUser,
    branchId: string,
    dto: StockRequestCreateDto,
  ) {
    if (!has(user, 'stock.request', 'inventory.manage', 'stock.approve'))
      throw new ForbiddenException('Permission stock.request required');
    if (
      dto.fromPlace === dto.toPlace ||
      [dto.fromPlace, dto.toPlace].includes(TRANSIT)
    )
      throw new BadRequestException('Source and destination must differ');
    const dup = await this.prisma.cormierStockRequest.findUnique({
      where: {
        branchId_clientRequestId: {
          branchId,
          clientRequestId: dto.clientRequestId,
        },
      },
    });
    if (dup) return { id: dup.id, no: `DI-0${dup.number}`, duplicate: true };
    const r = await this.prisma.$transaction(async (tx) => {
      const ing = await tx.ingredient.findFirst({
        where: { id: dto.ingredientId, branchId, isActive: true },
      });
      if (!ing) throw new NotFoundException('Stock item not found');
      const from = await this.place(tx, branchId, dto.fromPlace);
      const to = await this.place(tx, branchId, dto.toPlace);
      return tx.cormierStockRequest.create({
        data: {
          branchId,
          number: await this.nextNumber(tx, branchId, 'request'),
          ingredientId: ing.id,
          fromLocationId: from.id,
          toLocationId: to.id,
          quantity: dto.quantity,
          status: 'Pending Approval',
          clientRequestId: dto.clientRequestId,
          createdById: user.id,
        },
      });
    });
    await this.audit.record({
      userId: user.id,
      action: 'cormier.stock_request',
      entity: 'CormierStockRequest',
      entityId: r.id,
      metadata: { no: r.number, status: r.status, quantity: dto.quantity },
    });
    return { id: r.id, no: `DI-0${r.number}` };
  }

  async stepRequest(
    user: SessionUser,
    branchId: string,
    id: string,
    dto: StockRequestStepDto,
  ) {
    const done = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM cormier_stock_requests WHERE id = ${id} FOR UPDATE`;
      const r = await tx.cormierStockRequest.findFirst({
        where: { id, branchId },
      });
      if (!r) throw new NotFoundException('Request not found');
      const q = Number(r.quantity);
      const need = (status: string) => {
        if (r.status !== status)
          throw fail('REQUEST_STATE', `Request is ${r.status}`);
      };
      switch (dto.action) {
        case 'approve':
        case 'reject': {
          need('Pending Approval');
          if (!has(user, 'stock.approve'))
            throw new ForbiddenException('Permission stock.approve required');
          if (r.createdById === user.id)
            throw new ForbiddenException('You cannot approve your own request');
          if (dto.action === 'reject' && !dto.reason)
            throw new BadRequestException('Reason required');
          return tx.cormierStockRequest.update({
            where: { id },
            data:
              dto.action === 'approve'
                ? { status: 'Approved', approvedById: user.id }
                : {
                    status: 'Rejected',
                    approvedById: user.id,
                    rejectReason: dto.reason,
                  },
          });
        }
        case 'prepare': {
          need('Approved');
          if (!has(user, 'inventory.manage'))
            throw new ForbiddenException('Store only');
          if (
            (await this.level(tx, r.ingredientId, r.fromLocationId)) <
            q - 1e-9
          )
            throw fail('STOCK_SHORT', 'Not enough stock at the source');
          return tx.cormierStockRequest.update({
            where: { id },
            data: { status: 'Preparing' },
          });
        }
        case 'dispatch': {
          need('Preparing');
          if (!has(user, 'inventory.manage'))
            throw new ForbiddenException('Store only');
          if (
            (await this.level(tx, r.ingredientId, r.fromLocationId)) <
            q - 1e-9
          )
            throw fail('STOCK_SHORT', 'Not enough stock at the source');
          const transit = await this.place(tx, branchId, TRANSIT, true);
          await this.moveLevel(tx, r.ingredientId, r.fromLocationId, -q);
          await this.moveLevel(tx, r.ingredientId, transit.id, q);
          await tx.locationTransfer.create({
            data: {
              branchId,
              ingredientId: r.ingredientId,
              fromLocationId: r.fromLocationId,
              toLocationId: transit.id,
              quantity: q,
              note: `DI-0${r.number}`,
              createdById: user.id,
            },
          });
          return tx.cormierStockRequest.update({
            where: { id },
            data: {
              status: 'Dispatched',
              inTransit: q,
              dispatchedById: user.id,
            },
          });
        }
        case 'receive': {
          need('Dispatched');
          if (r.createdById !== user.id && !has(user, 'stock.approve'))
            throw new ForbiddenException('Only the requester or a manager');
          const left = Number(r.inTransit);
          const got = r3(dto.quantity ?? left);
          if (got <= 0 || got > left + 1e-9)
            throw new BadRequestException(`At most ${left} in transit`);
          const transit = await this.place(tx, branchId, TRANSIT, true);
          await this.level(tx, r.ingredientId, transit.id);
          await this.moveLevel(tx, r.ingredientId, transit.id, -got);
          await this.moveLevel(tx, r.ingredientId, r.toLocationId, got);
          await tx.locationTransfer.create({
            data: {
              branchId,
              ingredientId: r.ingredientId,
              fromLocationId: transit.id,
              toLocationId: r.toLocationId,
              quantity: got,
              note: `DI-0${r.number}`,
              createdById: user.id,
            },
          });
          const rest = r3(left - got);
          return tx.cormierStockRequest.update({
            where: { id },
            data: {
              inTransit: rest,
              received: { increment: got },
              receivedById: user.id,
              ...(rest <= 0 ? { status: 'Received' } : {}),
            },
          });
        }
      }
    });
    await this.audit.record({
      userId: user.id,
      action: 'cormier.stock_request',
      entity: 'CormierStockRequest',
      entityId: id,
      metadata: {
        no: done.number,
        step: dto.action,
        status: done.status,
        ...(dto.quantity ? { quantity: dto.quantity } : {}),
        ...(dto.reason ? { reason: dto.reason } : {}),
      },
    });
    return { id, no: `DI-0${done.number}`, status: done.status };
  }

  // --- declared loss ---

  async waste(user: SessionUser, branchId: string, dto: StockWasteDto) {
    if (!has(user, 'stock.request', 'inventory.manage', 'stock.approve'))
      throw new ForbiddenException('Permission stock.request required');
    const dup = await this.prisma.cormierWaste.findUnique({
      where: {
        branchId_clientRequestId: {
          branchId,
          clientRequestId: dto.clientRequestId,
        },
      },
    });
    if (dup) return { id: dup.id, duplicate: true };
    const w = await this.prisma.$transaction(async (tx) => {
      const place = await this.place(tx, branchId, dto.place);
      if (place.name === TRANSIT)
        throw new BadRequestException('Not in transit');
      const at = await this.level(tx, dto.ingredientId, place.id);
      if (at < dto.quantity - 1e-9)
        throw fail('STOCK_SHORT', `Only ${at} at ${place.name}`);
      const portions = await this.stock.consumeStock(
        tx,
        branchId,
        dto.ingredientId,
        dto.quantity,
        {
          type: 'WASTE',
          note: `Perte · ${dto.reason}`,
          userId: user.id,
          allowNegative: true,
          refs: { locationId: place.id },
        },
      );
      await this.moveLevel(tx, dto.ingredientId, place.id, -dto.quantity);
      const ing = await tx.ingredient.findUniqueOrThrow({
        where: { id: dto.ingredientId },
      });
      const value = portions.reduce((s, p) => s + p.quantity * p.unitCost, 0);
      return tx.cormierWaste.create({
        data: {
          branchId,
          ingredientId: dto.ingredientId,
          locationId: place.id,
          quantity: dto.quantity,
          unitCost: value > 0 ? value / dto.quantity : ing.costPerUnit,
          reason: dto.reason,
          clientRequestId: dto.clientRequestId,
          createdById: user.id,
        },
      });
    });
    await this.audit.record({
      userId: user.id,
      action: 'cormier.stock_waste',
      entity: 'CormierWaste',
      entityId: w.id,
      metadata: {
        ingredientId: dto.ingredientId,
        place: dto.place,
        quantity: dto.quantity,
        reason: dto.reason,
      },
    });
    return { id: w.id };
  }

  // --- physical count of one place ---

  async count(user: SessionUser, branchId: string, dto: StockCountDto) {
    if (!has(user, 'inventory.manage', 'stock.approve'))
      throw new ForbiddenException('Store or manager only');
    const dup = await this.prisma.cormierStockCount.findUnique({
      where: {
        branchId_clientRequestId: {
          branchId,
          clientRequestId: dto.clientRequestId,
        },
      },
    });
    if (dup) return { id: dup.id, no: `INV-0${dup.number}`, duplicate: true };
    const c = await this.prisma.$transaction(async (tx) => {
      const approver = await this.voids.approverFor(
        tx,
        user,
        branchId,
        { place: dto.place, lines: dto.lines },
        dto.approval,
        'stock.approve',
      );
      const place = await this.place(tx, branchId, dto.place);
      const number = await this.nextNumber(tx, branchId, 'count');
      const lines: Record<string, number | string>[] = [];
      for (const l of [...dto.lines].sort((a, b) =>
        a.ingredientId.localeCompare(b.ingredientId),
      )) {
        const ing = await tx.ingredient.findFirst({
          where: { id: l.ingredientId, branchId },
        });
        if (!ing) throw new NotFoundException('Stock item not found');
        const theoretical = await this.level(tx, ing.id, place.id);
        const diff = r3(l.counted - theoretical);
        lines.push({
          ingredientId: ing.id,
          theoretical,
          counted: l.counted,
          diff,
          unitCost: Number(ing.costPerUnit),
        });
        if (!diff) continue;
        await this.moveLevel(tx, ing.id, place.id, diff);
        await tx.ingredient.update({
          where: { id: ing.id },
          data: { currentStock: Dec(ing.currentStock).plus(diff) },
        });
        await tx.stockMovement.create({
          data: {
            branchId,
            ingredientId: ing.id,
            type: 'ADJUSTMENT',
            quantity: diff,
            note: `INV-0${number} · comptage ${place.name}`,
            locationId: place.id,
            createdById: user.id,
          },
        });
      }
      return tx.cormierStockCount.create({
        data: {
          branchId,
          number,
          locationId: place.id,
          lines: lines as Prisma.InputJsonValue,
          createdById: user.id,
          approvedById: approver.id,
          approvalMode: approver.mode,
          clientRequestId: dto.clientRequestId,
        },
      });
    });
    await this.audit.record({
      userId: user.id,
      action: 'cormier.stock_count',
      entity: 'CormierStockCount',
      entityId: c.id,
      metadata: {
        no: c.number,
        place: dto.place,
        lines: c.lines,
        approvedById: c.approvedById,
        approvalMode: c.approvalMode,
      },
    });
    return { id: c.id, no: `INV-0${c.number}` };
  }

  // --- void after preparation: manager confirms what physically happened ---

  async reviewVoid(
    user: SessionUser,
    branchId: string,
    voidId: string,
    dto: VoidReviewDto,
  ) {
    if (!has(user, 'stock.approve'))
      throw new ForbiddenException('Permission stock.approve required');
    const v = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.cormierVoid.updateMany({
        where: { id: voidId, branchId, reviewStatus: 'À vérifier' },
        data: {
          reviewStatus:
            dto.decision === 'waste' ? 'Perte confirmée' : 'Sans perte',
          reviewReason: dto.reason,
          reviewedById: user.id,
          reviewedAt: new Date(),
          loss: dto.decision === 'waste',
        },
      });
      if (!updated.count) throw fail('REVIEW_DONE', 'Already reviewed');
      const row = await tx.cormierVoid.findUniqueOrThrow({
        where: { id: voidId },
      });
      if (dto.decision === 'waste')
        await this.stockSvc.voidWaste(
          tx,
          user.id,
          branchId,
          row.id,
          row.orderItemId,
          row.quantity,
          `${row.reason} · ${dto.reason}`,
        );
      return row;
    });
    await this.audit.record({
      userId: user.id,
      action: 'cormier.void_review',
      entity: 'CormierVoid',
      entityId: v.id,
      metadata: { decision: dto.decision, reason: dto.reason },
    });
    return { id: v.id, status: v.reviewStatus };
  }

  // Requests, losses, voids to review and quality notices for the stock screens.
  async view(user: SessionUser, branchId: string, cost: boolean) {
    const since = new Date(Date.now() - 36 * 3600 * 1000);
    const [reqs, waste, voids, places] = await Promise.all([
      this.prisma.cormierStockRequest.findMany({
        where: {
          branchId,
          OR: [
            { status: { notIn: ['Received', 'Rejected'] } },
            { updatedAt: { gte: since } },
          ],
        },
        orderBy: { number: 'desc' },
        take: 100,
      }),
      this.prisma.cormierWaste.findMany({
        where: { branchId, createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      this.prisma.cormierVoid.findMany({
        where: {
          branchId,
          OR: [
            { reviewStatus: 'À vérifier' },
            { createdAt: { gte: since }, disposition: { not: null } },
          ],
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      this.prisma.stockLocation.findMany({ where: { branchId } }),
    ]);
    const ids = [
      ...new Set([
        ...reqs.map((r) => r.ingredientId),
        ...waste.map((w) => w.ingredientId),
      ]),
    ];
    const ings = new Map(
      (
        await this.prisma.ingredient.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true, unit: true },
        })
      ).map((i) => [i.id, i]),
    );
    const userIds = [
      ...new Set([
        ...reqs.map((r) => r.createdById),
        ...waste.map((w) => w.createdById),
        ...voids.map((v) => v.requestedById),
      ]),
    ];
    const names = new Map(
      (
        await this.prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true },
        })
      ).map((u) => [u.id, u.name]),
    );
    const placeName = new Map(places.map((p) => [p.id, p.name]));
    const items = new Map(
      (
        await this.prisma.orderItem.findMany({
          where: { id: { in: voids.map((v) => v.orderItemId) } },
          select: { id: true, nameSnapshot: true },
        })
      ).map((i) => [i.id, i.nameSnapshot]),
    );
    const rounds = await this.prisma.cormierRound.findMany({
      where: { orderId: { in: [...new Set(voids.map((v) => v.orderId))] } },
      select: { number: true, orderItemIds: true },
    });
    const noOf = (orderItemId: string) =>
      rounds.find((r) => r.orderItemIds.includes(orderItemId))?.number ?? 0;
    const requests = reqs.map((r) => {
      const i = ings.get(r.ingredientId);
      const u = i ? (UNIT[i.unit] ?? i.unit) : '';
      const q = Number(r.quantity);
      const from = placeName.get(r.fromLocationId) ?? '';
      const to = placeName.get(r.toLocationId) ?? '';
      return {
        id: r.id,
        no: `DI-0${r.number}`,
        from: to,
        source: from,
        ingredientId: r.ingredientId,
        quantity: q,
        remaining: Number(r.inTransit),
        received: Number(r.received),
        it: `${i?.name ?? ''} × ${q} ${u} · ${from} → ${to}`,
        by: names.get(r.createdById) ?? '',
        byId: r.createdById,
        st: r.status,
        ...(r.rejectReason ? { why: r.rejectReason } : {}),
      };
    });
    const losses = waste.map((w) => {
      const i = ings.get(w.ingredientId);
      return {
        id: w.id,
        t: hm(w.createdAt),
        it: i?.name ?? '',
        q: `${Number(w.quantity)} ${i ? (UNIT[i.unit] ?? i.unit) : ''}`,
        why: w.reason,
        by: names.get(w.createdById) ?? '',
        loc: (w.locationId && placeName.get(w.locationId)) || '',
        v: cost
          ? Math.round(Number(w.quantity) * Number(w.unitCost) * 100) / 100
          : 0,
        ...(w.alreadyDeducted ? { alreadyDeducted: true } : {}),
      };
    });
    const review = voids
      .filter((v) => v.reviewStatus)
      .map((v) => ({
        id: v.id,
        no: noOf(v.orderItemId),
        product: items.get(v.orderItemId) ?? '',
        q: v.quantity,
        why: v.reason,
        by: names.get(v.requestedById) ?? '',
        stage: v.kitchenStatus,
        status: v.reviewStatus,
        ...(v.reviewReason ? { resolution: v.reviewReason } : {}),
      }));
    // A dish sent back for quality after preparation: the store checks the rest of the lot.
    const notices = voids
      .filter(
        (v) =>
          /qualit/i.test(v.reason) &&
          v.disposition !== 'returned' &&
          v.disposition !== 'none',
      )
      .map((v) => ({
        id: `q-${v.id}`,
        kind: 'quality',
        product: items.get(v.orderItemId) ?? '',
        no: noOf(v.orderItemId),
      }));
    return { requests, waste: losses, voidReview: review, notices };
  }
}
