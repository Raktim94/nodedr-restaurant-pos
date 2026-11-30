import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import type {
  ApprovalProof,
  ApprovalRequestDto,
  PosCompDto,
  PosRefundDto,
  PosTransferDto,
  PosVoidDto,
  SessionUser,
} from '@nodedr-restaurant/types';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CormierCashService } from './cormier-cash.service';
import { CormierStockService } from './cormier-stock.service';
import { round2 } from './cormier-pos.totals';
import { CustomerLockService } from './customer-lock.service';

const APPROVER_PERMISSION = 'orders.cancel';
const PERM_FOR: Record<string, string> = {
  void: 'orders.cancel',
  transfer: 'orders.cancel',
  comp: 'orders.cancel',
  refund: 'refunds.process',
  count: 'stock.approve',
  transform: 'stock.approve',
};
const APPROVER_PERMS = ['orders.cancel', 'refunds.process', 'stock.approve'];
const APPROVAL_TTL_MS = 15 * 60 * 1000;
const STARTED = new Set(['PREPARING', 'READY', 'SERVED']);
const KEPT = 'Produit conservé / réaffecté (sans perte confirmée)';
const LOST = 'Produit jeté / détruit (perte confirmée)';
// Void after preparation (prototype voidDisposition, D-022): these reasons say
// the product was served or kept; any other reason needs a manager's review.
const NO_WASTE = new Set([
  KEPT,
  'Correction facturation (produit servi)',
  'Courtoisie direction',
]);

type Target =
  | PosVoidDto['target']
  | Omit<PosTransferDto, 'approval'>
  | PosCompDto['target']
  | RefundTarget
  | CountTarget
  | { runId: string };
export type CountTarget = {
  place: string;
  lines: { ingredientId: string; counted: number }[];
};
type RefundTarget = { invoiceNo: string; amount: number; method: string };
const keyOf = (target: Target) =>
  createHash('sha256').update(JSON.stringify(target)).digest('hex');

// Cormier RMS — void of items already sent to the kitchen or bar (étape 3c,
// D-019). Always approved by a holder of orders.cancel: on site with their
// PIN, or from their own device (request valid 15 minutes, used once). The
// line stays on the fiche, struck out; its kitchen ticket shows « Annulé »; a
// started or discarded item is recorded as a loss for the Food Cost.
@Injectable()
export class CormierVoidService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly lock: CustomerLockService,
    private readonly cash: CormierCashService,
    private readonly stockSvc: CormierStockService,
  ) {}

  // --- approvals ---

  async request(user: SessionUser, branchId: string, dto: ApprovalRequestDto) {
    const a = await this.prisma.cormierApproval.create({
      data: {
        branchId,
        action: dto.action,
        label: dto.label,
        targetKey: keyOf(
          dto.action === 'void' || dto.action === 'comp'
            ? dto.payload.target
            : dto.action === 'refund'
              ? {
                  invoiceNo: dto.payload.invoiceNo,
                  amount: dto.payload.amount,
                  method: dto.payload.method,
                }
              : dto.action === 'count'
                ? { place: dto.payload.place, lines: dto.payload.lines }
                : dto.payload,
        ),
        payload: dto.payload,
        requestedById: user.id,
      },
    });
    await this.audit.record({
      userId: user.id,
      action: 'cormier.approval_requested',
      entity: 'CormierApproval',
      entityId: a.id,
      metadata: { action: dto.action, label: dto.label },
    });
    return { id: a.id, status: a.status };
  }

  async list(user: SessionUser, branchId: string) {
    await this.prisma.cormierApproval.updateMany({
      where: {
        branchId,
        status: 'approved',
        decidedAt: { lt: new Date(Date.now() - APPROVAL_TTL_MS) },
      },
      data: { status: 'expired' },
    });
    const canApprove = APPROVER_PERMS.filter((p) =>
      user.permissions.includes(p),
    );
    const approver = canApprove.length > 0;
    const rows = await this.prisma.cormierApproval.findMany({
      where: {
        branchId,
        createdAt: { gte: new Date(Date.now() - 12 * 3600 * 1000) },
        ...(approver ? {} : { requestedById: user.id }),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    const names = new Map(
      (
        await this.prisma.user.findMany({
          where: {
            id: {
              in: [
                ...new Set(
                  rows.flatMap((r) => [r.requestedById, r.decidedById ?? '']),
                ),
              ],
            },
          },
          select: { id: true, name: true },
        })
      ).map((u) => [u.id, u.name]),
    );
    return rows
      .filter(
        (r) =>
          r.requestedById === user.id ||
          canApprove.includes(PERM_FOR[r.action] ?? APPROVER_PERMISSION),
      )
      .map((r) => ({
        id: r.id,
        action: r.action,
        label: r.label,
        payload: r.payload,
        status: r.status,
        by: names.get(r.requestedById) ?? '',
        byId: r.requestedById,
        decidedBy: r.decidedById ? (names.get(r.decidedById) ?? '') : null,
        at: r.createdAt.toISOString(),
      }));
  }

  async decide(
    user: SessionUser,
    branchId: string,
    id: string,
    decision: 'approved' | 'rejected',
  ) {
    const a = await this.prisma.cormierApproval.findFirst({
      where: { id, branchId },
    });
    if (!a) throw new NotFoundException('Request not found');
    if (!user.permissions.includes(PERM_FOR[a.action] ?? APPROVER_PERMISSION))
      throw new ForbiddenException('Manager permission required');
    if (a.requestedById === user.id)
      throw new ForbiddenException('You cannot approve your own request');
    const r = await this.prisma.cormierApproval.updateMany({
      where: { id, status: 'pending' },
      data: { status: decision, decidedById: user.id, decidedAt: new Date() },
    });
    if (!r.count) throw new ConflictException('Request already decided');
    await this.audit.record({
      userId: user.id,
      action:
        decision === 'approved'
          ? 'cormier.approval_granted'
          : 'cormier.approval_rejected',
      entity: 'CormierApproval',
      entityId: id,
      metadata: {
        action: a.action,
        label: a.label,
        requestedById: a.requestedById,
      },
    });
    return { id, status: decision };
  }

  /** Who approves this action: the user himself (if manager), a PIN on site, or a remote approval. */
  async approverFor(
    tx: Prisma.TransactionClient,
    user: SessionUser,
    branchId: string,
    target: Target,
    proof?: ApprovalProof,
    perm: string = APPROVER_PERMISSION,
  ): Promise<{ id: string; mode: 'self' | 'pin' | 'remote' }> {
    if (!proof) {
      if (user.permissions.includes(perm)) return { id: user.id, mode: 'self' };
      throw new ForbiddenException({
        code: 'APPROVAL_REQUIRED',
        message: 'A manager must approve this void',
      });
    }
    if ('requestId' in proof) {
      const a = await tx.cormierApproval.findFirst({
        where: { id: proof.requestId, branchId },
      });
      if (!a || a.requestedById !== user.id || a.targetKey !== keyOf(target))
        throw new ForbiddenException({
          code: 'APPROVAL_INVALID',
          message: 'Approval does not match this action',
        });
      if (
        a.status !== 'approved' ||
        !a.decidedAt ||
        Date.now() - a.decidedAt.getTime() > APPROVAL_TTL_MS
      )
        throw new ForbiddenException({
          code: 'APPROVAL_INVALID',
          message: 'Approval not granted, used or expired',
        });
      const used = await tx.cormierApproval.updateMany({
        where: { id: a.id, status: 'approved' },
        data: { status: 'used', usedAt: new Date() },
      });
      if (!used.count)
        throw new ForbiddenException({
          code: 'APPROVAL_INVALID',
          message: 'Approval already used',
        });
      return { id: a.decidedById!, mode: 'remote' };
    }
    if (proof.approverId === user.id)
      throw new ForbiddenException({
        code: 'APPROVAL_INVALID',
        message: 'Another person must approve',
      });
    const approver = await tx.user.findFirst({
      where: {
        id: proof.approverId,
        restaurantId: user.restaurantId,
        isActive: true,
        pinHash: { not: null },
        branches: { some: { branchId } },
        role: {
          permissions: { some: { permission: { key: perm } } },
        },
      },
      select: { id: true, pinHash: true },
    });
    if (!approver || !(await bcrypt.compare(proof.pin, approver.pinHash!)))
      throw new ForbiddenException({
        code: 'APPROVAL_PIN',
        message: 'Incorrect manager PIN',
      });
    return { id: approver.id, mode: 'pin' };
  }

  // --- void ---

  async void(user: SessionUser, branchId: string, dto: PosVoidDto) {
    const lines = await this.linesOf(branchId, dto.target);
    const order = await this.prisma.order.findFirst({
      where: { id: lines[0].orderId, branchId },
      select: { id: true, status: true, customerId: true, orderNumber: true },
    });
    if (!order || order.status !== 'OPEN')
      throw new ConflictException('Closed invoice: use a refund instead');
    return this.lock.run(order.customerId ?? order.id, async () => {
      const done = await this.prisma.$transaction(async (tx) => {
        const approver = await this.approverFor(
          tx,
          user,
          branchId,
          dto.target,
          dto.approval,
        );
        const voided: { name: string; qty: number; loss: boolean }[] = [];
        for (const l of lines) {
          const fresh = await tx.orderItem.findUnique({
            where: { id: l.id },
            include: { kotItems: true },
          });
          if (!fresh || fresh.status === 'CANCELLED') continue;
          const qty =
            'lineId' in dto.target
              ? Math.min(dto.target.qty, fresh.quantity)
              : fresh.quantity;
          const kitchenStatus = fresh.kotItems[0]?.status ?? fresh.status;
          const started = STARTED.has(kitchenStatus);
          const disposition = !started
            ? 'returned'
            : dto.reason === LOST
              ? 'waste'
              : NO_WASTE.has(dto.reason)
                ? 'none'
                : 'review';
          const loss = disposition === 'waste';
          let voidedItemId = fresh.id;
          if (qty < fresh.quantity) {
            // Partial void: the rest stays, a cancelled copy carries the voided quantity.
            await tx.orderItem.update({
              where: { id: fresh.id },
              data: {
                quantity: fresh.quantity - qty,
                lineTotal:
                  Number(fresh.unitPriceSnapshot) * (fresh.quantity - qty),
              },
            });
            const copy = await tx.orderItem.create({
              data: {
                orderId: fresh.orderId,
                menuItemId: fresh.menuItemId,
                nameSnapshot: fresh.nameSnapshot,
                unitPriceSnapshot: fresh.unitPriceSnapshot,
                taxRateSnapshot: fresh.taxRateSnapshot,
                quantity: qty,
                lineTotal: Number(fresh.unitPriceSnapshot) * qty,
                kitchenNote: fresh.kitchenNote,
                status: 'CANCELLED',
              },
            });
            voidedItemId = copy.id;
            if (fresh.kotItems[0])
              await tx.kotItem.create({
                data: {
                  kotId: fresh.kotItems[0].kotId,
                  orderItemId: copy.id,
                  status: 'CANCELLED',
                },
              });
            const round = await tx.cormierRound.findFirst({
              where: { orderItemIds: { has: fresh.id } },
            });
            if (round)
              await tx.cormierRound.update({
                where: { id: round.id },
                data: { orderItemIds: [...round.orderItemIds, copy.id] },
              });
          } else {
            await tx.orderItem.update({
              where: { id: fresh.id },
              data: { status: 'CANCELLED' },
            });
            await tx.kotItem.updateMany({
              where: { orderItemId: fresh.id },
              data: { status: 'CANCELLED' },
            });
          }
          // Not started in the kitchen: the ingredients go back to their place (D-021).
          if (!STARTED.has(kitchenStatus))
            await this.stockSvc.returnLine(
              tx,
              user.id,
              branchId,
              fresh.id,
              qty,
            );
          const v = await tx.cormierVoid.create({
            data: {
              branchId,
              orderId: fresh.orderId,
              orderItemId: voidedItemId,
              menuItemId: fresh.menuItemId,
              quantity: qty,
              unitPrice: fresh.unitPriceSnapshot,
              reason: dto.reason,
              comment: dto.comment || null,
              kitchenStatus,
              loss,
              disposition,
              reviewStatus: disposition === 'review' ? 'À vérifier' : null,
              requestedById: user.id,
              approvedById: approver.id,
              approvalMode: approver.mode,
            },
          });
          // Thrown away after preparation: the stock the sale took becomes a loss (no new deduction).
          if (disposition === 'waste')
            await this.stockSvc.voidWaste(
              tx,
              user.id,
              branchId,
              v.id,
              fresh.id,
              qty,
              dto.reason,
            );
          voided.push({ name: fresh.nameSnapshot, qty, loss });
        }
        if (!voided.length)
          throw new ConflictException('Nothing left to cancel');
        await CormierVoidService.syncCancelled(tx, order.id);
        // A ticket with every line cancelled is cancelled.
        const kots = await tx.kot.findMany({
          where: { orderId: order.id, status: { not: 'CANCELLED' } },
          include: { items: { select: { status: true } } },
        });
        const dead = kots.filter(
          (k) =>
            k.items.length && k.items.every((i) => i.status === 'CANCELLED'),
        );
        if (dead.length)
          await tx.kot.updateMany({
            where: { id: { in: dead.map((k) => k.id) } },
            data: { status: 'CANCELLED' },
          });
        return { approver, voided };
      });
      await this.audit.record({
        userId: user.id,
        action: 'cormier.void',
        entity: 'Order',
        entityId: order.id,
        metadata: {
          orderNumber: order.orderNumber,
          items: done.voided,
          reason: dto.reason,
          comment: dto.comment,
          approvedById: done.approver.id,
          approvalMode: done.approver.mode,
        },
      });
      return { voided: done.voided };
    });
  }

  private async linesOf(branchId: string, target: PosVoidDto['target']) {
    let ids: string[] = [];
    if ('lineId' in target) ids = [target.lineId];
    else if ('roundId' in target) {
      const r = await this.prisma.cormierRound.findFirst({
        where: { id: target.roundId, branchId },
      });
      if (!r) throw new NotFoundException('Round not found');
      if (r.hold)
        throw new BadRequestException(
          'Held round: delete it from the fiche, no approval needed',
        );
      ids = r.orderItemIds;
    } else {
      const k = await this.prisma.kot.findFirst({
        where: { id: target.ticketId, order: { branchId } },
        include: { items: true },
      });
      if (!k) throw new NotFoundException('Ticket not found');
      ids = k.items.map((i) => i.orderItemId);
    }
    const lines = await this.prisma.orderItem.findMany({
      where: {
        id: { in: ids },
        order: { branchId },
        status: { not: 'CANCELLED' },
      },
      select: { id: true, orderId: true },
    });
    if (!lines.length) throw new NotFoundException('Nothing to cancel');
    return lines;
  }

  /**
   * NodeDR moves every line of a ticket with the ticket (accept, prepare…);
   * a voided line must stay cancelled on the kitchen side.
   */
  static async syncCancelled(
    tx: Prisma.TransactionClient | PrismaService,
    orderId: string,
  ) {
    await tx.kotItem.updateMany({
      where: {
        orderItem: { orderId, status: 'CANCELLED' },
        status: { not: 'CANCELLED' },
      },
      data: { status: 'CANCELLED' },
    });
  }

  /** A held round never reached the kitchen: it can simply be removed. */
  async dropHeld(user: SessionUser, branchId: string, roundId: string) {
    const r = await this.prisma.cormierRound.findFirst({
      where: { id: roundId, branchId, hold: true, orderId: null },
    });
    if (!r) throw new NotFoundException('Held round not found');
    await this.prisma.cormierRound.delete({ where: { id: r.id } });
    await this.audit.record({
      userId: user.id,
      action: 'cormier.held_round_removed',
      entity: 'CormierRound',
      entityId: r.id,
      metadata: { no: r.number, customerId: r.customerId },
    });
    return { ok: true };
  }

  // --- transfer between fiches (error on the customer) ---

  /**
   * Moves a whole fiche, or some sent lines, to another customer. Free while
   * neither fiche has a payment; with a payment on either side a manager
   * approves (D-019). Kitchen tickets follow a whole fiche.
   */
  async transfer(user: SessionUser, branchId: string, dto: PosTransferDto) {
    if (dto.from === dto.to) throw new BadRequestException('Same customer');
    const [from, to] = await Promise.all(
      [dto.from, dto.to].map((id) =>
        this.prisma.customer.findFirst({
          where: { id, branchId },
          select: { id: true, name: true },
        }),
      ),
    );
    if (!from || !to) throw new NotFoundException('Customer not found');
    const target = {
      from: dto.from,
      to: dto.to,
      ...(dto.lines ? { lines: dto.lines } : {}),
    };
    const [a, b] = [dto.from, dto.to].sort();
    return this.lock.run(a, () =>
      this.lock.run(b, async () => {
        const done = await this.prisma.$transaction(async (tx) => {
          const openOf = (customerId: string) =>
            tx.order.findFirst({
              where: { branchId, customerId, status: 'OPEN' },
              include: {
                cormierPayments: { select: { id: true } },
                items: { select: { id: true, status: true } },
              },
              orderBy: { createdAt: 'desc' },
            });
          const src = await openOf(dto.from);
          const dst = await openOf(dto.to);
          const held = await tx.cormierRound.count({
            where: {
              branchId,
              customerId: dto.from,
              hold: true,
              orderId: null,
            },
          });
          if (!src && !held)
            throw new NotFoundException('No open fiche to transfer');
          const paid =
            (src?.cormierPayments.length ?? 0) +
              (dst?.cormierPayments.length ?? 0) >
            0;
          const approver = paid
            ? await this.approverFor(tx, user, branchId, target, dto.approval)
            : { id: user.id, mode: 'self' as const };

          if (dto.lines) {
            if (!src)
              throw new NotFoundException('No sent lines on this fiche');
            if (!dst)
              throw new BadRequestException({
                code: 'TRANSFER_NEEDS_FICHE',
                message:
                  'Open a fiche for this customer first, or transfer the whole fiche',
              });
            const ok = new Set(
              src.items
                .filter((i) => i.status !== 'CANCELLED')
                .map((i) => i.id),
            );
            if (!dto.lines.every((id) => ok.has(id)))
              throw new BadRequestException('Line not on this fiche');
            if (dto.lines.length === ok.size)
              throw new BadRequestException(
                'All lines: transfer the whole fiche instead',
              );
            await tx.orderItem.updateMany({
              where: { id: { in: dto.lines } },
              data: { orderId: dst.id },
            });
            const rounds = await tx.cormierRound.findMany({
              where: { orderId: src.id },
            });
            for (const r of rounds)
              if (r.orderItemIds.some((id) => dto.lines!.includes(id)))
                await tx.cormierRound.update({
                  where: { id: r.id },
                  data: {
                    orderItemIds: r.orderItemIds.filter(
                      (id) => !dto.lines!.includes(id),
                    ),
                  },
                });
            // The moved lines become one round on the destination fiche (same number + « T »).
            const last = await tx.cormierRound.aggregate({
              where: { branchId },
              _max: { number: true },
            });
            await tx.cormierRound.create({
              data: {
                branchId,
                customerId: dto.to,
                orderId: dst.id,
                number: (last._max.number ?? 4100) + 1,
                orderItemIds: dto.lines,
                createdById: user.id,
                clientRequestId: `transfer-${Date.now()}-${dto.lines[0]}`,
                sentAt: new Date(),
              },
            });
            return { approver, moved: dto.lines.length, whole: false };
          }

          // Whole fiche.
          await tx.cormierRound.updateMany({
            where: {
              branchId,
              customerId: dto.from,
              hold: true,
              orderId: null,
            },
            data: { customerId: dto.to },
          });
          if (src && !dst) {
            await tx.order.update({
              where: { id: src.id },
              data: {
                customerId: dto.to,
                guestName: (to.name ?? '').slice(0, 60),
              },
            });
            await tx.cormierRound.updateMany({
              where: { orderId: src.id },
              data: { customerId: dto.to },
            });
          } else if (src && dst) {
            await tx.orderItem.updateMany({
              where: { orderId: src.id },
              data: { orderId: dst.id },
            });
            await tx.kot.updateMany({
              where: { orderId: src.id },
              data: { orderId: dst.id },
            });
            await tx.cormierRound.updateMany({
              where: { orderId: src.id },
              data: { orderId: dst.id, customerId: dto.to },
            });
            await tx.cormierPayment.updateMany({
              where: { orderId: src.id },
              data: { orderId: dst.id },
            });
            await tx.cormierOrderBilling.deleteMany({
              where: { orderId: src.id },
            });
            await tx.order.update({
              where: { id: src.id },
              data: { status: 'CANCELLED' },
            });
          }
          return { approver, moved: src?.items.length ?? 0, whole: true };
        });
        await this.audit.record({
          userId: user.id,
          action: done.whole
            ? 'cormier.fiche_transferred'
            : 'cormier.lines_transferred',
          entity: 'Customer',
          entityId: dto.from,
          metadata: {
            to: dto.to,
            lines: dto.lines,
            approvedById: done.approver.id,
            approvalMode: done.approver.mode,
          },
        });
        return { moved: done.moved, whole: done.whole };
      }),
    );
  }

  // --- courtesy on a line (étape 3d) ---

  /** Offers a sent line (or part of it): billed at 0 after approval, price kept for reports. */
  async comp(user: SessionUser, branchId: string, dto: PosCompDto) {
    const line = await this.prisma.orderItem.findFirst({
      where: {
        id: dto.target.lineId,
        order: { branchId, status: 'OPEN' },
        status: { not: 'CANCELLED' },
      },
      select: {
        id: true,
        orderId: true,
        order: { select: { customerId: true, orderNumber: true } },
      },
    });
    if (!line) throw new NotFoundException('Line not found on an open fiche');
    return this.lock.run(line.order.customerId ?? line.orderId, async () => {
      const done = await this.prisma.$transaction(async (tx) => {
        const approver = await this.approverFor(
          tx,
          user,
          branchId,
          dto.target,
          dto.approval,
        );
        const fresh = await tx.orderItem.findUniqueOrThrow({
          where: { id: line.id },
          include: { kotItems: true },
        });
        if (Number(fresh.unitPriceSnapshot) === 0)
          throw new ConflictException('Line already offered or free');
        const qty = Math.min(dto.target.qty, fresh.quantity);
        let itemId = fresh.id;
        if (qty < fresh.quantity) {
          await tx.orderItem.update({
            where: { id: fresh.id },
            data: {
              quantity: fresh.quantity - qty,
              lineTotal:
                Number(fresh.unitPriceSnapshot) * (fresh.quantity - qty),
            },
          });
          const copy = await tx.orderItem.create({
            data: {
              orderId: fresh.orderId,
              menuItemId: fresh.menuItemId,
              nameSnapshot: fresh.nameSnapshot,
              unitPriceSnapshot: 0,
              taxRateSnapshot: fresh.taxRateSnapshot,
              quantity: qty,
              lineTotal: 0,
              kitchenNote: fresh.kitchenNote,
              status: fresh.status,
            },
          });
          itemId = copy.id;
          if (fresh.kotItems[0])
            await tx.kotItem.create({
              data: {
                kotId: fresh.kotItems[0].kotId,
                orderItemId: copy.id,
                status: fresh.kotItems[0].status,
              },
            });
          const round = await tx.cormierRound.findFirst({
            where: { orderItemIds: { has: fresh.id } },
          });
          if (round)
            await tx.cormierRound.update({
              where: { id: round.id },
              data: { orderItemIds: [...round.orderItemIds, copy.id] },
            });
        } else {
          await tx.orderItem.update({
            where: { id: fresh.id },
            data: { unitPriceSnapshot: 0, lineTotal: 0 },
          });
        }
        await tx.cormierComp.create({
          data: {
            branchId,
            orderId: fresh.orderId,
            orderItemId: itemId,
            menuItemId: fresh.menuItemId,
            quantity: qty,
            unitPrice: fresh.unitPriceSnapshot,
            reason: dto.reason,
            requestedById: user.id,
            approvedById: approver.id,
            approvalMode: approver.mode,
          },
        });
        return {
          approver,
          name: fresh.nameSnapshot,
          qty,
          value: round2(Number(fresh.unitPriceSnapshot) * qty),
        };
      });
      await this.audit.record({
        userId: user.id,
        action: 'cormier.comp',
        entity: 'Order',
        entityId: line.orderId,
        metadata: {
          orderNumber: line.order.orderNumber,
          item: done.name,
          qty: done.qty,
          value: done.value,
          reason: dto.reason,
          approvedById: done.approver.id,
          approvalMode: done.approver.mode,
        },
      });
      return { offered: done.qty, value: done.value };
    });
  }

  // --- refund / credit note on a closed invoice (étape 3d) ---

  async refund(user: SessionUser, branchId: string, dto: PosRefundDto) {
    const dup = await this.prisma.cormierRefund.findUnique({
      where: {
        branchId_clientRequestId: {
          branchId,
          clientRequestId: dto.clientRequestId,
        },
      },
    });
    if (dup)
      return {
        duplicate: true,
        creditNoteNo: dup.creditNoteNo,
        amount: Number(dup.amountHtg),
      };
    const bill = await this.prisma.cormierOrderBilling.findFirst({
      where: { branchId, invoiceNo: dto.invoiceNo, closedAt: { not: null } },
      include: { order: { select: { id: true, customerId: true } } },
    });
    if (!bill) throw new NotFoundException('Invoice not found');
    const target = {
      invoiceNo: dto.invoiceNo,
      amount: dto.amount,
      method: dto.method,
    };
    const r = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'cormier-refund:' + branchId}))`;
      const already = await tx.cormierRefund.aggregate({
        where: { branchId, invoiceNo: dto.invoiceNo },
        _sum: { amountHtg: true },
      });
      const left = round2(
        Number(bill.total ?? 0) - Number(already._sum.amountHtg ?? 0),
      );
      if (dto.amount > left + 0.005)
        throw new BadRequestException({
          code: 'REFUND_TOO_HIGH',
          message: `At most ${left} HTG left to refund on this invoice`,
        });
      const approver = await this.approverFor(
        tx,
        user,
        branchId,
        target,
        dto.approval,
        'refunds.process',
      );
      let cashSessionId: string | null = null;
      let accountId: string | null = null;
      if (dto.method === 'Cash HTG') {
        const session = await this.cash.open(branchId, tx);
        if (!session)
          throw new ConflictException({
            code: 'CASH_CLOSED',
            message: 'Open the cash register to refund in cash',
          });
        cashSessionId = session.id;
      }
      if (dto.method === 'Avoir client') {
        const prof = bill.order.customerId
          ? await tx.cormierCustomerProfile.findUnique({
              where: { customerId: bill.order.customerId },
            })
          : null;
        if (!prof?.creditStatus)
          throw new BadRequestException({
            code: 'AVOIR_NEEDS_ACCOUNT',
            message: 'This customer has no credit or prepaid account',
          });
        accountId = prof.customerId;
      }
      const n = await tx.cormierRefund.count({ where: { branchId } });
      const creditNoteNo = `AV-${String(n + 1).padStart(4, '0')}`;
      const row = await tx.cormierRefund.create({
        data: {
          branchId,
          orderId: bill.order.id,
          invoiceNo: dto.invoiceNo,
          creditNoteNo,
          amountHtg: dto.amount,
          method: dto.method,
          reason: dto.reason,
          cashSessionId,
          accountId,
          requestedById: user.id,
          approvedById: approver.id,
          approvalMode: approver.mode,
          clientRequestId: dto.clientRequestId,
        },
      });
      if (accountId)
        await tx.cormierAccountEntry.create({
          data: {
            branchId,
            customerId: accountId,
            kind: 'pay',
            amountHtg: dto.amount,
            method: 'Avoir',
            ref: `${creditNoteNo} sur ${dto.invoiceNo}`,
            orderId: bill.order.id,
            clientRequestId: `refund:${row.id}`,
            byId: user.id,
          },
        });
      return { row, approver };
    });
    await this.audit.record({
      userId: user.id,
      action: 'cormier.refund',
      entity: 'Order',
      entityId: bill.order.id,
      metadata: {
        invoiceNo: dto.invoiceNo,
        creditNoteNo: r.row.creditNoteNo,
        amount: dto.amount,
        method: dto.method,
        reason: dto.reason,
        approvedById: r.approver.id,
        approvalMode: r.approver.mode,
      },
    });
    return {
      duplicate: false,
      creditNoteNo: r.row.creditNoteNo,
      amount: dto.amount,
    };
  }
}
