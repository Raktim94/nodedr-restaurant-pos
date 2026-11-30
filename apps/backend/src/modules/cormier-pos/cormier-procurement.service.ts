import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  CormierSupplierInvoiceDto,
  CormierSupplierPaymentDto,
  PurchaseOrderFromRequestDto,
  PurchaseRequestCreateDto,
  PurchaseRequestDecisionDto,
  QuotationCreateDto,
  SessionUser,
} from '@nodedr-restaurant/types';
import { AuditService } from '../../audit/audit.service';
import { PrismaService } from '../../prisma/prisma.service';

type Tx = Prisma.TransactionClient;
const has = (u: SessionUser, ...p: string[]) =>
  p.some((x) => u.permissions.includes(x));
const fail = (code: string, message: string) =>
  new ConflictException({ code, message });
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const pad = (p: string, n: number) => `${p}-${String(n).padStart(4, '0')}`;
const day = (s: string) => new Date(`${s}T00:00:00Z`);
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
const PR_STATUS: Record<string, string> = {
  DRAFT: 'Brouillon',
  PENDING_APPROVAL: 'À approuver',
  APPROVED: 'Cotations',
  REJECTED: 'Rejetée',
  CONVERTED: 'Commandée',
};
const PAY_METHOD = {
  Virement: 'BANK_TRANSFER',
  Chèque: 'OTHER',
  'Espèces (trésorerie)': 'CASH',
  MonCash: 'WALLET',
} as const;
// An invoice matches its reception within 1 HTG or 0.5 % (rounding, small fees).
const MATCH_TOLERANCE = (v: number) => Math.max(1, v * 0.005);

// Cormier RMS étape 4f-2 (D-027): purchase request (stock items) → approval by
// the direction → optional quotations (a supplier may be chosen without one,
// the order is then flagged « Sans cotation ») → purchase order → reception
// (4f-1) → supplier invoice matched against the reception → payments by the
// accountant, outside the POS cash register. NodeDR tables are reused; numbers
// are taken under a branch lock so two people never get the same one.
@Injectable()
export class CormierProcurementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async lockNumber(tx: Tx, branchId: string, kind: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`cormier:${kind}:${branchId}`}))`;
  }

  async createRequest(
    user: SessionUser,
    branchId: string,
    dto: PurchaseRequestCreateDto,
  ) {
    if (!has(user, 'stock.request', 'inventory.manage', 'purchase.manage'))
      throw new ForbiddenException('Purchase request right required');
    const dup = await this.prisma.cormierPurchaseRequestMeta.findUnique({
      where: {
        branchId_clientRequestId: {
          branchId,
          clientRequestId: dto.clientRequestId,
        },
      },
    });
    if (dup)
      return {
        id: dup.purchaseRequestId,
        no: pad('DA', dup.number),
        duplicate: true,
      };
    const ids = dto.lines.map((l) => l.ingredientId);
    if (new Set(ids).size !== ids.length)
      throw new BadRequestException('Each item once');
    const r = await this.prisma.$transaction(async (tx) => {
      const n = await tx.ingredient.count({
        where: { id: { in: ids }, branchId, isActive: true },
      });
      if (n !== ids.length) throw new NotFoundException('Stock item not found');
      await this.lockNumber(tx, branchId, 'da');
      const last = await tx.cormierPurchaseRequestMeta.aggregate({
        where: { branchId },
        _max: { number: true },
      });
      const number = (last._max.number ?? 0) + 1;
      const pr = await tx.purchaseRequest.create({
        data: {
          branchId,
          requestNumber: pad('DA', number),
          status: 'PENDING_APPROVAL',
          notes: dto.notes,
          requestedById: user.id,
          items: {
            create: dto.lines.map((l) => ({
              ingredientId: l.ingredientId,
              quantityRequested: l.quantity,
            })),
          },
        },
      });
      await tx.cormierPurchaseRequestMeta.create({
        data: {
          purchaseRequestId: pr.id,
          branchId,
          number,
          department: dto.department,
          priority: dto.priority,
          budget: dto.budget ?? null,
          clientRequestId: dto.clientRequestId,
        },
      });
      return { id: pr.id, no: pad('DA', number) };
    });
    await this.audit.record({
      userId: user.id,
      action: 'cormier.purchase_request',
      entity: 'PurchaseRequest',
      entityId: r.id,
      metadata: {
        no: r.no,
        department: dto.department,
        priority: dto.priority,
        lines: dto.lines,
      },
    });
    return r;
  }

  async decide(
    user: SessionUser,
    branchId: string,
    id: string,
    dto: PurchaseRequestDecisionDto,
  ) {
    if (!has(user, 'purchase.approve'))
      throw new ForbiddenException(
        'Purchase approval reserved to the direction',
      );
    const pr = await this.prisma.purchaseRequest.findFirst({
      where: { id, branchId },
    });
    if (!pr) throw new NotFoundException('Purchase request not found');
    if (pr.requestedById === user.id)
      throw new ForbiddenException('You cannot approve your own request');
    if (dto.decision === 'reject' && !dto.reason)
      throw new BadRequestException('Reason required');
    const status = dto.decision === 'approve' ? 'APPROVED' : 'REJECTED';
    await this.prisma.$transaction(async (tx) => {
      const done = await tx.purchaseRequest.updateMany({
        where: { id, status: 'PENDING_APPROVAL' },
        data: { status, approvedById: user.id },
      });
      if (!done.count) throw fail('REQUEST_STATE', 'Already decided');
      if (dto.reason)
        await tx.cormierPurchaseRequestMeta.update({
          where: { purchaseRequestId: id },
          data: { rejectReason: dto.reason },
        });
    });
    await this.audit.record({
      userId: user.id,
      action: 'cormier.purchase_request_decision',
      entity: 'PurchaseRequest',
      entityId: id,
      metadata: {
        decision: dto.decision,
        ...(dto.reason ? { reason: dto.reason } : {}),
      },
    });
    return { id, status: PR_STATUS[status] };
  }

  async addQuote(
    user: SessionUser,
    branchId: string,
    requestId: string,
    dto: QuotationCreateDto,
  ) {
    if (!has(user, 'purchase.manage'))
      throw new ForbiddenException('Purchasing only');
    const dup = await this.prisma.cormierQuotationMeta.findUnique({
      where: {
        branchId_clientRequestId: {
          branchId,
          clientRequestId: dto.clientRequestId,
        },
      },
    });
    if (dup) return { id: dup.quotationId, duplicate: true };
    const q = await this.prisma.$transaction(async (tx) => {
      const pr = await tx.purchaseRequest.findFirst({
        where: { id: requestId, branchId },
        include: { items: true },
      });
      if (!pr) throw new NotFoundException('Purchase request not found');
      if (pr.status !== 'APPROVED')
        throw fail('REQUEST_STATE', `Request is ${PR_STATUS[pr.status]}`);
      const supplier = await tx.supplier.findFirst({
        where: { id: dto.supplierId, branchId, isActive: true },
      });
      if (!supplier) throw new NotFoundException('Supplier not found');
      const price = new Map(
        dto.prices.map((p) => [p.ingredientId, p.unitPrice]),
      );
      if (pr.items.some((i) => !price.has(i.ingredientId)))
        throw new BadRequestException(
          'A price is needed for every requested item',
        );
      await this.lockNumber(tx, branchId, 'ct');
      const count = await tx.supplierQuotation.count({ where: { branchId } });
      const quote = await tx.supplierQuotation.create({
        data: {
          branchId,
          supplierId: supplier.id,
          quotationNumber: pad('CT', count + 1),
          status: 'RECEIVED',
          createdById: user.id,
          items: {
            create: pr.items.map((i) => ({
              ingredientId: i.ingredientId,
              quantityQuoted: i.quantityRequested,
              unitPrice: price.get(i.ingredientId)!,
            })),
          },
        },
      });
      await tx.cormierQuotationMeta.create({
        data: {
          quotationId: quote.id,
          branchId,
          purchaseRequestId: pr.id,
          leadDays: dto.leadDays,
          terms: dto.terms ?? null,
          clientRequestId: dto.clientRequestId,
        },
      });
      return quote;
    });
    await this.audit.record({
      userId: user.id,
      action: 'cormier.quotation',
      entity: 'SupplierQuotation',
      entityId: q.id,
      metadata: {
        no: q.quotationNumber,
        supplierId: dto.supplierId,
        requestId,
        prices: dto.prices,
      },
    });
    return { id: q.id, no: q.quotationNumber };
  }

  // Purchase order from an approved request: from a chosen quotation, or
  // without one (supplier and prices given, flagged « Sans cotation »).
  async order(
    user: SessionUser,
    branchId: string,
    requestId: string,
    dto: PurchaseOrderFromRequestDto,
  ) {
    if (!has(user, 'purchase.manage'))
      throw new ForbiddenException('Purchasing only');
    const dup = await this.prisma.cormierPurchaseOrderMeta.findUnique({
      where: {
        branchId_clientRequestId: {
          branchId,
          clientRequestId: dto.clientRequestId,
        },
      },
    });
    if (dup) {
      const po = await this.prisma.purchaseOrder.findUniqueOrThrow({
        where: { id: dup.purchaseOrderId },
      });
      return { id: po.id, no: po.poNumber, duplicate: true };
    }
    if (!dto.quotationId && !(dto.supplierId && dto.prices?.length))
      throw new BadRequestException('A quotation, or a supplier and prices');
    const res = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM purchase_requests WHERE id = ${requestId} FOR UPDATE`;
      const pr = await tx.purchaseRequest.findFirst({
        where: { id: requestId, branchId },
        include: { items: true },
      });
      if (!pr) throw new NotFoundException('Purchase request not found');
      if (pr.status !== 'APPROVED')
        throw fail('REQUEST_STATE', `Request is ${PR_STATUS[pr.status]}`);
      let supplierId: string;
      let price: Map<string, number>;
      let leadDays = 1;
      if (dto.quotationId) {
        const meta = await tx.cormierQuotationMeta.findUnique({
          where: { quotationId: dto.quotationId },
        });
        if (meta?.purchaseRequestId !== pr.id)
          throw new BadRequestException('Quotation of another request');
        const q = await tx.supplierQuotation.findUniqueOrThrow({
          where: { id: dto.quotationId },
          include: { items: true },
        });
        supplierId = q.supplierId;
        price = new Map(
          q.items.map((i) => [i.ingredientId, Number(i.unitPrice)]),
        );
        leadDays = meta.leadDays;
        await tx.supplierQuotation.update({
          where: { id: q.id },
          data: { status: 'ACCEPTED' },
        });
        const others = (
          await tx.cormierQuotationMeta.findMany({
            where: { purchaseRequestId: pr.id },
          })
        )
          .map((m) => m.quotationId)
          .filter((id) => id !== q.id);
        if (others.length)
          await tx.supplierQuotation.updateMany({
            where: { id: { in: others } },
            data: { status: 'REJECTED' },
          });
      } else {
        const s = await tx.supplier.findFirst({
          where: { id: dto.supplierId, branchId, isActive: true },
        });
        if (!s) throw new NotFoundException('Supplier not found');
        supplierId = s.id;
        price = new Map(dto.prices!.map((p) => [p.ingredientId, p.unitPrice]));
        const meta = await tx.cormierSupplierMeta.findUnique({
          where: { supplierId },
        });
        leadDays = meta?.leadDays ?? 1;
      }
      if (pr.items.some((i) => !price.has(i.ingredientId)))
        throw new BadRequestException(
          'A price is needed for every requested item',
        );
      await this.lockNumber(tx, branchId, 'bc');
      const last = await tx.purchaseOrder.findMany({
        where: { branchId, poNumber: { startsWith: 'BC-' } },
        select: { poNumber: true },
      });
      const number =
        Math.max(0, ...last.map((p) => Number(p.poNumber.slice(3)) || 0)) + 1;
      const expected = dto.expectedDate
        ? day(dto.expectedDate)
        : new Date(Date.now() + leadDays * 864e5);
      const items = pr.items.map((i) => ({
        ingredientId: i.ingredientId,
        quantityOrdered: i.quantityRequested,
        unitCost: price.get(i.ingredientId)!,
      }));
      const po = await tx.purchaseOrder.create({
        data: {
          branchId,
          supplierId,
          poNumber: pad('BC', number),
          status: 'SENT',
          expectedDate: expected,
          totalAmount: r2(
            items.reduce(
              (s, i) => s + Number(i.quantityOrdered) * i.unitCost,
              0,
            ),
          ),
          createdById: user.id,
          notes: `Demande ${pr.requestNumber}`,
          items: { create: items },
        },
      });
      await tx.cormierPurchaseOrderMeta.create({
        data: {
          purchaseOrderId: po.id,
          branchId,
          purchaseRequestId: pr.id,
          quotationId: dto.quotationId ?? null,
          withoutQuote: !dto.quotationId,
          clientRequestId: dto.clientRequestId,
        },
      });
      await tx.purchaseRequest.update({
        where: { id: pr.id },
        data: { status: 'CONVERTED' },
      });
      return { po, withoutQuote: !dto.quotationId };
    });
    await this.audit.record({
      userId: user.id,
      action: 'cormier.purchase_order',
      entity: 'PurchaseOrder',
      entityId: res.po.id,
      metadata: {
        no: res.po.poNumber,
        requestId,
        quotationId: dto.quotationId ?? null,
        withoutQuote: res.withoutQuote,
        total: Number(res.po.totalAmount),
      },
    });
    return {
      id: res.po.id,
      no: res.po.poNumber,
      withoutQuote: res.withoutQuote,
    };
  }

  // Supplier invoice entered against a reception; matched when the amount is
  // the received value (within 1 HTG or 0.5 %).
  async invoice(
    user: SessionUser,
    branchId: string,
    receptionId: string,
    dto: CormierSupplierInvoiceDto,
  ) {
    if (!has(user, 'accounting.manage'))
      throw new ForbiddenException('Accounting only');
    const dup = await this.prisma.cormierInvoiceMatch.findUnique({
      where: {
        branchId_clientRequestId: {
          branchId,
          clientRequestId: dto.clientRequestId,
        },
      },
    });
    if (dup) return { id: dup.supplierInvoiceId, duplicate: true };
    const res = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM cormier_receptions WHERE id = ${receptionId} FOR UPDATE`;
      const rec = await tx.cormierReception.findFirst({
        where: { id: receptionId, branchId },
      });
      if (!rec) throw new NotFoundException('Reception not found');
      if (await tx.cormierInvoiceMatch.findUnique({ where: { receptionId } }))
        throw fail(
          'ALREADY_INVOICED',
          'This reception already has its invoice',
        );
      const invoiceNo = dto.invoiceNo.trim();
      const other = await tx.cormierReception.findFirst({
        where: {
          branchId,
          supplierId: rec.supplierId,
          invoiceNo,
          id: { not: rec.id },
        },
      });
      const sameNo = await tx.supplierInvoice.findFirst({
        where: {
          branchId,
          supplierId: rec.supplierId,
          invoiceNumber: invoiceNo,
          status: { not: 'CANCELLED' },
        },
      });
      if (other || sameNo)
        throw fail(
          'INVOICE_DUPLICATE',
          `Invoice ${invoiceNo} already recorded`,
        );
      const lines = rec.lines as { accepted: number; unitCost: number }[];
      const received = r2(
        lines.reduce((s, l) => s + l.accepted * l.unitCost, 0),
      );
      const gap = r2(dto.amount - received);
      const matched = Math.abs(gap) <= MATCH_TOLERANCE(received);
      const meta = await tx.cormierSupplierMeta.findUnique({
        where: { supplierId: rec.supplierId },
      });
      const days = Number(meta?.terms?.match(/(\d+)\s*jours?/)?.[1] ?? 0);
      const inv = await tx.supplierInvoice.create({
        data: {
          branchId,
          supplierId: rec.supplierId,
          purchaseOrderId: rec.purchaseOrderId,
          goodsReceiptId: rec.goodsReceiptId,
          invoiceNumber: invoiceNo,
          invoiceDate: day(dto.invoiceDate),
          dueDate: dto.dueDate
            ? day(dto.dueDate)
            : new Date(day(dto.invoiceDate).getTime() + days * 864e5),
          totalAmount: dto.amount,
          recordedById: user.id,
          notes: matched ? 'Rapprochée' : `Écart ${gap} HTG avec la réception`,
        },
      });
      await tx.cormierInvoiceMatch.create({
        data: {
          supplierInvoiceId: inv.id,
          branchId,
          receptionId,
          receivedValue: received,
          gap,
          clientRequestId: dto.clientRequestId,
        },
      });
      await tx.cormierReception.update({
        where: { id: receptionId },
        data: {
          invoiceNo: rec.invoiceNo ?? invoiceNo,
          status: matched ? 'Rapprochée' : 'Écart facture',
        },
      });
      return { inv, gap, matched, received };
    });
    await this.audit.record({
      userId: user.id,
      action: 'cormier.supplier_invoice',
      entity: 'SupplierInvoice',
      entityId: res.inv.id,
      metadata: {
        invoiceNo: dto.invoiceNo,
        amount: dto.amount,
        received: res.received,
        gap: res.gap,
      },
    });
    return { id: res.inv.id, matched: res.matched, gap: res.gap };
  }

  // Payment of a supplier invoice by the accountant; never touches the POS cash.
  async pay(
    user: SessionUser,
    branchId: string,
    invoiceId: string,
    dto: CormierSupplierPaymentDto,
  ) {
    if (!has(user, 'accounting.manage'))
      throw new ForbiddenException('Accounting only');
    const dup = await this.prisma.cormierSupplierPaymentMeta.findUnique({
      where: {
        branchId_clientRequestId: {
          branchId,
          clientRequestId: dto.clientRequestId,
        },
      },
    });
    if (dup) return { id: dup.supplierPaymentId, duplicate: true };
    const res = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM supplier_invoices WHERE id = ${invoiceId} FOR UPDATE`;
      const inv = await tx.supplierInvoice.findFirst({
        where: { id: invoiceId, branchId },
      });
      if (!inv) throw new NotFoundException('Invoice not found');
      if (['PAID', 'CANCELLED'].includes(inv.status))
        throw fail('INVOICE_CLOSED', `Invoice is ${inv.status}`);
      const left = r2(
        Number(inv.totalAmount) -
          Number(inv.amountPaid) -
          Number(inv.creditedAmount),
      );
      if (dto.amount > left + 0.005)
        throw fail('OVERPAY', `At most ${left} HTG left to pay`);
      const pay = await tx.supplierPayment.create({
        data: {
          branchId,
          supplierInvoiceId: inv.id,
          amount: dto.amount,
          paymentMethod: PAY_METHOD[dto.method],
          reference: [dto.method, dto.reference].filter(Boolean).join(' · '),
          recordedById: user.id,
        },
      });
      const paid = r2(Number(inv.amountPaid) + dto.amount);
      await tx.supplierInvoice.update({
        where: { id: inv.id },
        data: {
          amountPaid: paid,
          status:
            r2(Number(inv.totalAmount) - paid - Number(inv.creditedAmount)) <=
            0.005
              ? 'PAID'
              : 'PARTIALLY_PAID',
        },
      });
      await tx.cormierSupplierPaymentMeta.create({
        data: {
          supplierPaymentId: pay.id,
          branchId,
          method: dto.method,
          clientRequestId: dto.clientRequestId,
        },
      });
      return { pay, rest: r2(left - dto.amount) };
    });
    await this.audit.record({
      userId: user.id,
      action: 'cormier.supplier_payment',
      entity: 'SupplierPayment',
      entityId: res.pay.id,
      metadata: {
        invoiceId,
        amount: dto.amount,
        method: dto.method,
        reference: dto.reference ?? null,
      },
    });
    return { id: res.pay.id, rest: res.rest };
  }

  // Requests (with their quotations), order flags and invoices for the screens.
  async view(branchId: string, cost: boolean) {
    const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);
    const [reqs, metas, quotes, poMeta, invoices, matches] = await Promise.all([
      this.prisma.purchaseRequest.findMany({
        where: {
          branchId,
          OR: [
            { status: { in: ['PENDING_APPROVAL', 'APPROVED'] } },
            { updatedAt: { gte: since } },
          ],
        },
        include: {
          items: { include: { ingredient: true } },
          requestedBy: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 60,
      }),
      this.prisma.cormierPurchaseRequestMeta.findMany({ where: { branchId } }),
      this.prisma.cormierQuotationMeta.findMany({ where: { branchId } }),
      this.prisma.cormierPurchaseOrderMeta.findMany({ where: { branchId } }),
      this.prisma.supplierInvoice.findMany({
        where: {
          branchId,
          OR: [
            { status: { in: ['UNPAID', 'PARTIALLY_PAID'] } },
            { updatedAt: { gte: since } },
          ],
        },
        orderBy: { invoiceDate: 'desc' },
        take: 100,
      }),
      this.prisma.cormierInvoiceMatch.findMany({ where: { branchId } }),
    ]);
    const meta = new Map(metas.map((m) => [m.purchaseRequestId, m]));
    const quoteRows = await this.prisma.supplierQuotation.findMany({
      where: { id: { in: quotes.map((q) => q.quotationId) } },
      include: { items: true },
    });
    const qById = new Map(quoteRows.map((q) => [q.id, q]));
    const requests = reqs
      .filter((r) => meta.has(r.id))
      .map((r) => {
        const m = meta.get(r.id)!;
        const qs = quotes
          .filter((q) => q.purchaseRequestId === r.id)
          .map((q) => {
            const x = qById.get(q.quotationId)!;
            return {
              id: x.id,
              no: x.quotationNumber,
              sup: x.supplierId,
              amount: cost
                ? r2(
                    x.items.reduce(
                      (s, i) =>
                        s + Number(i.quantityQuoted) * Number(i.unitPrice),
                      0,
                    ),
                  )
                : 0,
              lead: q.leadDays,
              terms: q.terms ?? '—',
              st: x.status,
              prices: x.items.map((i) => [
                i.ingredientId,
                cost ? Number(i.unitPrice) : 0,
              ]),
            };
          })
          .sort((a, b) => a.amount - b.amount);
        return {
          id: r.id,
          no: r.requestNumber,
          dept: m.department,
          it: r.items
            .map(
              (i) =>
                `${i.ingredient.name} ${Number(i.quantityRequested)} ${UNIT[i.ingredient.unit] ?? ''}`,
            )
            .join(', '),
          lines: r.items.map((i) => [
            i.ingredientId,
            Number(i.quantityRequested),
          ]),
          prio: m.priority,
          amt: cost ? Number(m.budget ?? 0) : 0,
          st: PR_STATUS[r.status] ?? r.status,
          by: r.requestedBy.name,
          byId: r.requestedById,
          ...(m.rejectReason ? { why: m.rejectReason } : {}),
          quotes: qs,
        };
      });
    const flags = Object.fromEntries(
      poMeta.map((p) => [p.purchaseOrderId, { withoutQuote: p.withoutQuote }]),
    );
    const matchByInvoice = new Map(
      matches.map((m) => [m.supplierInvoiceId, m]),
    );
    const supplierInvoices = invoices.map((i) => {
      const m = matchByInvoice.get(i.id);
      return {
        id: i.id,
        no: i.invoiceNumber,
        sup: i.supplierId,
        receptionId: m?.receptionId ?? null,
        date: i.invoiceDate.toISOString().slice(0, 10),
        due: i.dueDate ? i.dueDate.toISOString().slice(0, 10) : null,
        amount: cost ? Number(i.totalAmount) : 0,
        paid: cost ? Number(i.amountPaid) : 0,
        gap: cost && m ? Number(m.gap) : 0,
        st: i.status,
      };
    });
    return { purchaseRequests: requests, poFlags: flags, supplierInvoices };
  }
}
