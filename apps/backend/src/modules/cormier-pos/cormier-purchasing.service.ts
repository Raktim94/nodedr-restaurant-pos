import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ReceptionDto, SessionUser } from '@nodedr-restaurant/types';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';
import { GoodsReceiptsService } from '../inventory/goods-receipts.service';

export const STORE = 'Store central';
const PRICE_GAP = 0.05; // invoiced more than 5 % above the reference price
const r3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;
const fail = (code: string, message: string) =>
  new ConflictException({ code, message });
const br = (n: number) => `BR-${String(n).padStart(4, '0')}`;
const stamp = (d: Date) =>
  `${d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', timeZone: 'America/Port-au-Prince' })} ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Port-au-Prince' })}`;
const ddmm = (d: Date) =>
  d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'UTC',
  });
const PO_STATUS: Record<string, string> = {
  DRAFT: 'Brouillon',
  SENT: 'Envoyé',
  PARTIALLY_RECEIVED: 'Réception partielle',
  RECEIVED: 'Clôturé',
  CANCELLED: 'Annulé',
};

type Line = {
  ingredientId: string;
  delivered: number;
  rejected: number;
  accepted: number;
  unitCost: number;
  reference: number;
  lot: string | null;
  expiry: string | null;
  purchaseOrderItemId?: string;
};

// Cormier RMS étape 4f-1 (D-026): goods come in at the Store central, with or
// without a purchase order. The NodeDR receipt does the stock work (batch with
// lot and expiry, weighted average cost, PO quantities); Cormier keeps the
// supplier invoice number (never twice), refused quantities and price gaps.
@Injectable()
export class CormierPurchasingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly receipts: GoodsReceiptsService,
  ) {}

  async receive(user: SessionUser, branchId: string, dto: ReceptionDto) {
    if (!user.permissions.includes('inventory.manage'))
      throw new ForbiddenException('Reception reserved to the store');
    const dup = await this.prisma.cormierReception.findUnique({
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
        no: br(dup.number),
        status: dup.status,
        duplicate: true,
      };
    const invoiceNo = dto.invoiceNo?.trim() || null;
    const r = await this.prisma.$transaction(
      async (tx) => {
        const supplier = await tx.supplier.findFirst({
          where: { id: dto.supplierId, branchId, isActive: true },
        });
        if (!supplier) throw new NotFoundException('Supplier not found');
        const store = await tx.stockLocation.findFirst({
          where: { branchId, name: STORE, isActive: true },
        });
        if (!store)
          throw new BadRequestException(`Stock place "${STORE}" missing`);
        if (invoiceNo) {
          const seen = await tx.cormierReception.findFirst({
            where: { branchId, supplierId: supplier.id, invoiceNo },
          });
          if (seen)
            throw fail(
              'INVOICE_DUPLICATE',
              `Invoice ${invoiceNo} already received (${br(seen.number)})`,
            );
        }
        const po = dto.purchaseOrderId
          ? await tx.purchaseOrder.findFirst({
              where: {
                id: dto.purchaseOrderId,
                branchId,
                supplierId: supplier.id,
              },
              include: { items: true },
            })
          : null;
        if (dto.purchaseOrderId && !po)
          throw new NotFoundException('Purchase order not found');
        if (po && !['SENT', 'PARTIALLY_RECEIVED'].includes(po.status))
          throw fail('PO_CLOSED', `Purchase order is ${PO_STATUS[po.status]}`);
        const ings = new Map(
          (
            await tx.ingredient.findMany({
              where: {
                id: { in: dto.lines.map((l) => l.ingredientId) },
                branchId,
              },
            })
          ).map((i) => [i.id, i]),
        );
        const lines: Line[] = [];
        for (const l of dto.lines) {
          const ing = ings.get(l.ingredientId);
          if (!ing) throw new NotFoundException('Stock item not found');
          if (l.rejected > l.delivered + 1e-9)
            throw new BadRequestException('Refused more than delivered');
          const accepted = r3(l.delivered - l.rejected);
          let reference = Number(ing.costPerUnit);
          let purchaseOrderItemId: string | undefined;
          if (po) {
            const item = po.items.find(
              (i) => i.ingredientId === l.ingredientId,
            );
            if (!item)
              throw new BadRequestException(
                `${ing.name} is not on the purchase order`,
              );
            const left =
              Number(item.quantityOrdered) - Number(item.quantityReceived);
            if (accepted > left + 1e-9)
              throw fail('OVER_ORDER', `${ing.name}: ${left} left to receive`);
            reference = Number(item.unitCost);
            purchaseOrderItemId = item.id;
          }
          lines.push({
            ingredientId: ing.id,
            delivered: l.delivered,
            rejected: l.rejected,
            accepted,
            unitCost: l.unitCost ?? reference,
            reference,
            lot: l.lot?.trim() || null,
            expiry: l.expiry ?? null,
            purchaseOrderItemId,
          });
        }
        const taken = lines.filter((l) => l.accepted > 0);
        if (!taken.length)
          throw fail('NOTHING_ACCEPTED', 'No accepted quantity');
        const priceGaps = lines
          .filter(
            (l) =>
              l.reference > 0 && l.unitCost > l.reference * (1 + PRICE_GAP),
          )
          .map((l) => ({
            ingredientId: l.ingredientId,
            name: ings.get(l.ingredientId)!.name,
            reference: l.reference,
            unitCost: l.unitCost,
          }));
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`cormier:reception:${branchId}`}))`;
        const last = await tx.cormierReception.aggregate({
          where: { branchId },
          _max: { number: true },
        });
        const number = Math.max(last._max.number ?? 0, 210) + 1;
        const grn = await this.receipts.applyGoodsReceipt(
          tx,
          branchId,
          user.id,
          {
            supplierId: supplier.id,
            purchaseOrderId: po?.id,
            locationId: store.id,
            notes: `Cormier ${br(number)}${invoiceNo ? ' · facture ' + invoiceNo : ''}`,
            items: taken.map((l) => ({
              ingredientId: l.ingredientId,
              purchaseOrderItemId: l.purchaseOrderItemId,
              quantity: l.accepted,
              unitCost: l.unitCost,
              ...(l.lot ? { batchNumber: l.lot } : {}),
              ...(l.expiry
                ? { expiryDate: new Date(`${l.expiry}T00:00:00Z`) }
                : {}),
            })),
          },
        );
        const status = priceGaps.length
          ? 'Écart de prix'
          : invoiceNo
            ? 'À rapprocher'
            : 'Facture attendue';
        return tx.cormierReception.create({
          data: {
            branchId,
            number,
            goodsReceiptId: grn.id,
            supplierId: supplier.id,
            purchaseOrderId: po?.id ?? null,
            invoiceNo,
            lines: lines.map((l) => ({
              ingredientId: l.ingredientId,
              delivered: l.delivered,
              rejected: l.rejected,
              accepted: l.accepted,
              unitCost: l.unitCost,
              reference: l.reference,
              lot: l.lot,
              expiry: l.expiry,
            })),
            priceGaps: priceGaps,
            status,
            clientRequestId: dto.clientRequestId,
            createdById: user.id,
          },
        });
      },
      { timeout: 20000 },
    );
    await this.audit.record({
      userId: user.id,
      action: 'cormier.reception',
      entity: 'CormierReception',
      entityId: r.id,
      metadata: {
        no: br(r.number),
        supplierId: r.supplierId,
        purchaseOrderId: r.purchaseOrderId,
        invoiceNo: r.invoiceNo,
        status: r.status,
      },
    });
    return {
      id: r.id,
      no: br(r.number),
      status: r.status,
      priceGaps: r.priceGaps,
    };
  }

  // Suppliers, open purchase orders and receptions for the V15.7 screens.
  async view(branchId: string, cost: boolean) {
    const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);
    const [suppliers, metas, pos, recs, invoices] = await Promise.all([
      this.prisma.supplier.findMany({
        where: { branchId, isActive: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.cormierSupplierMeta.findMany({ where: { branchId } }),
      this.prisma.purchaseOrder.findMany({
        where: {
          branchId,
          OR: [
            { status: { in: ['SENT', 'PARTIALLY_RECEIVED'] } },
            { updatedAt: { gte: since } },
          ],
        },
        include: { items: true },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.cormierReception.findMany({
        where: { branchId, createdAt: { gte: since } },
        orderBy: { number: 'desc' },
        take: 100,
      }),
      this.prisma.supplierInvoice.findMany({
        where: { branchId, status: { in: ['UNPAID', 'PARTIALLY_PAID'] } },
      }),
    ]);
    const meta = new Map(metas.map((m) => [m.supplierId, m]));
    const now = Date.now();
    const supplierRows = suppliers.map((s) => {
      const m = meta.get(s.id);
      const open = invoices.filter((i) => i.supplierId === s.id);
      const due = open.reduce(
        (a, i) =>
          a +
          Number(i.totalAmount) -
          Number(i.amountPaid) -
          Number(i.creditedAmount),
        0,
      );
      const late = open.filter((i) => i.dueDate && i.dueDate.getTime() < now);
      const gaps = recs.filter(
        (r) => r.supplierId === s.id && (r.priceGaps as unknown[]).length,
      );
      const alert = late.length
        ? `Facture échue le ${ddmm(late[0].dueDate!)}`
        : gaps.length
          ? `Écart de prix · ${br(gaps[0].number)}`
          : '';
      return {
        id: s.id,
        n: s.name,
        cat: m?.category ?? '',
        cur: m?.currency ?? 'HTG',
        terms: m?.terms ?? '—',
        rate: m?.rating ? Number(m.rating) : 0,
        lead: m?.leadDays ?? 0,
        due: cost ? Math.round(due * 100) / 100 : 0,
        alert,
      };
    });
    const po = pos.map((p) => ({
      id: p.id,
      no: p.poNumber,
      sup: p.supplierId,
      it: p.items.map((i) => [
        i.ingredientId,
        Number(i.quantityOrdered),
        cost ? Number(i.unitCost) : 0,
        cost ? Number(i.unitCost) : 0,
      ]),
      accepted: p.items.map((i) => Number(i.quantityReceived)),
      st: PO_STATUS[p.status] ?? p.status,
      eta: p.expectedDate ? ddmm(p.expectedDate) : '—',
    }));
    const poNo = new Map(pos.map((p) => [p.id, p.poNumber]));
    const extraPo = recs.filter(
      (r) => r.purchaseOrderId && !poNo.has(r.purchaseOrderId),
    );
    if (extraPo.length)
      for (const p of await this.prisma.purchaseOrder.findMany({
        where: { id: { in: extraPo.map((r) => r.purchaseOrderId!) } },
        select: { id: true, poNumber: true },
      }))
        poNo.set(p.id, p.poNumber);
    const receptions = recs.map((r) => ({
      id: r.id,
      no: br(r.number),
      sup: r.supplierId,
      po: (r.purchaseOrderId && poNo.get(r.purchaseOrderId)) || '',
      t: stamp(r.createdAt),
      lines: (r.lines as Line[])
        .filter((l) => l.accepted > 0)
        .map((l) => [
          l.ingredientId,
          l.accepted,
          cost ? l.unitCost : 0,
          l.lot ?? '—',
          l.expiry ? `${l.expiry.slice(8, 10)}/${l.expiry.slice(5, 7)}` : '—',
        ]),
      inv: r.invoiceNo ?? '—',
      st: r.status,
    }));
    const priceNotices = recs
      .filter((r) => (r.priceGaps as unknown[]).length)
      .map((r) => ({
        id: `p-${r.id}`,
        kind: 'price',
        no: br(r.number),
        supplier: suppliers.find((s) => s.id === r.supplierId)?.name ?? '',
        items: (r.priceGaps as { name: string }[]).map((g) => g.name),
      }));
    return {
      suppliers: supplierRows,
      purchaseOrders: po,
      receptions,
      priceNotices,
    };
  }
}
