// Cormier RMS — schemas specific to the Cormier Plage Resort fork.
// Kept in their own file so upstream NodeDR updates merge cleanly.
import { z } from "zod";

// Service zones: where a guest is served (Plage, Terrasse, Restaurant, Bar, Chambre…).
export const serviceZoneSchema = z.object({
  name: z.string().trim().min(1).max(40),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
});
export type ServiceZoneDto = z.infer<typeof serviceZoneSchema>;

export const serviceZoneUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(40),
    sortOrder: z.coerce.number().int().min(0).max(999),
    isActive: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to change");
export type ServiceZoneUpdateDto = z.infer<typeof serviceZoneUpdateSchema>;

// Zones created by "Créer les zones par défaut" when a branch has none yet.
export const CORMIER_DEFAULT_SERVICE_ZONES = ["Plage", "Terrasse", "Restaurant", "Bar", "Chambre"] as const;

// Shared stations (tablets, till PCs) enrolled for PIN sign-in (D-007).
export const stationEnrollSchema = z.object({
  branchId: z.string().min(1),
  name: z.string().trim().min(1).max(60),
  serial: z.string().trim().min(3).max(60).transform((s) => s.toUpperCase()),
  model: z.string().trim().max(60).optional(),
  location: z.string().trim().max(60).optional(),
});
export type StationEnrollDto = z.infer<typeof stationEnrollSchema>;

export const stationPinLoginSchema = z.object({
  userId: z.string().min(1),
  pin: z.string().regex(/^\d{4,8}$/, "4 to 8 digits"),
});
export type StationPinLoginDto = z.infer<typeof stationPinLoginSchema>;

export const staffPinSchema = z.object({
  pin: z.string().regex(/^\d{4,8}$/, "4 to 8 digits"),
});
export type StaffPinDto = z.infer<typeof staffPinSchema>;

export const ownPinSchema = staffPinSchema.extend({
  currentPassword: z.string().min(1),
});
export type OwnPinDto = z.infer<typeof ownPinSchema>;

// --- POS V15 (étape 2) ------------------------------------------------------

export const CORMIER_CUSTOMER_TYPES = [
  "passage",
  "heberge",
  "regulier",
  "entreprise",
  "credit",
  "employe",
  "vip",
  "jbs",
  "prepaid",
] as const;

export const posCustomerCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  phone: z.string().trim().max(30).optional(),
  type: z.enum(CORMIER_CUSTOMER_TYPES).default("passage"),
  room: z.string().trim().max(10).optional(),
  idDocType: z.string().trim().max(30).optional(),
  idDocNumber: z.string().trim().max(40).optional(),
  creditLimit: z.number().nonnegative().max(10_000_000).optional(),
});
export type PosCustomerCreateDto = z.infer<typeof posCustomerCreateSchema>;

export const posRoundSchema = z.object({
  clientRequestId: z.string().trim().min(8).max(80),
  hold: z.boolean().default(false),
  zone: z.string().trim().max(60).optional(),
  items: z
    .array(
      z.object({
        pid: z.string().min(1),
        q: z.number().int().positive().max(500),
        note: z.string().trim().max(200).optional(),
      }),
    )
    .min(1)
    .max(100),
});
export type PosRoundDto = z.infer<typeof posRoundSchema>;

export const posTicketStatusSchema = z.object({
  status: z.enum(["Accepted", "Preparing", "Ready", "Served"]),
});
export type PosTicketStatusDto = z.infer<typeof posTicketStatusSchema>;

// --- Encaissement (étape 2d, D-003 / D-004) ---------------------------------

/** Direct payment methods of the V15.7 cash screen; credit accounts come later. */
export const CORMIER_PAYMENT_METHODS = {
  "Cash HTG": ["HTG"],
  "Cash USD": ["USD"],
  "Carte bancaire": ["HTG", "USD"],
  MonCash: ["HTG"],
  NatCash: ["HTG"],
  "Chèque": ["HTG", "USD"],
  Virement: ["HTG", "USD"],
  // Étape 3b: charged to a customer account (accountId), in HTG.
  "Crédit": ["HTG"],
  "Compte prépayé": ["HTG"],
} as const;
export type CormierPaymentMethod = keyof typeof CORMIER_PAYMENT_METHODS;

export const posPaymentSchema = z.object({
  clientRequestId: z.string().trim().min(8).max(80),
  tip: z.number().nonnegative().max(1_000_000).default(0),
  lines: z
    .array(
      z.object({
        method: z.enum(Object.keys(CORMIER_PAYMENT_METHODS) as [CormierPaymentMethod, ...CormierPaymentMethod[]]),
        currency: z.enum(["HTG", "USD"]),
        amount: z.number().positive().max(100_000_000),
        reference: z.string().trim().max(80).optional(),
        accountId: z.string().min(1).optional(),
      }),
    )
    .min(1)
    .max(10),
});
export type PosPaymentDto = z.infer<typeof posPaymentSchema>;

export const posDiscountSchema = z.object({
  type: z.enum(["pct", "amt"]),
  value: z.number().positive().max(100_000_000),
  reason: z.string().trim().min(2).max(120),
});
export type PosDiscountDto = z.infer<typeof posDiscountSchema>;

export const posTaxExemptSchema = z
  .object({
    tca: z.boolean(),
    sc: z.boolean(),
    reason: z.string().trim().min(2).max(120),
    ref: z.string().trim().min(2).max(80),
  })
  .refine((v) => v.tca || v.sc, { message: "Choose TCA and/or service charge" });
export type PosTaxExemptDto = z.infer<typeof posTaxExemptSchema>;

export const posZoneSchema = z.object({ zone: z.string().trim().min(1).max(60) });
export type PosZoneDto = z.infer<typeof posZoneSchema>;

export const posRateSchema = z.object({ usd: z.number().min(1).max(100_000) });
export type PosRateDto = z.infer<typeof posRateSchema>;

// --- Caisse (étape 3a) -----------------------------------------------------

export const cashOpenSchema = z.object({
  cashierId: z.string().min(1),
  floatHtg: z.number().nonnegative().max(100_000_000),
  floatUsd: z.number().nonnegative().max(1_000_000),
});
export type CashOpenDto = z.infer<typeof cashOpenSchema>;

export const cashMoveSchema = z
  .object({
    kind: z.enum(["in", "out", "nosale"]),
    currency: z.enum(["HTG", "USD"]).optional(),
    amount: z.number().positive().max(100_000_000).optional(),
    reason: z.string().trim().min(2).max(120),
  })
  .refine((v) => v.kind === "nosale" || (v.currency && v.amount), {
    message: "Currency and amount are required for a cash in / out",
  });
export type CashMoveDto = z.infer<typeof cashMoveSchema>;

export const cashCloseSchema = z.object({
  countedHtg: z.number().nonnegative().max(100_000_000),
  countedUsd: z.number().nonnegative().max(1_000_000),
  reason: z.string().trim().max(200).optional(),
});
export type CashCloseDto = z.infer<typeof cashCloseSchema>;

// --- Comptes de crédit (étape 3b) --------------------------------------------

export const CORMIER_CREDIT_TYPES = ["entreprise", "credit", "jbs", "prepaid", "employe"] as const;

export const creditAccountSchema = z.object({
  name: z.string().trim().min(1).max(80),
  phone: z.string().trim().max(30).optional(),
  type: z.enum(CORMIER_CREDIT_TYPES),
  limit: z.number().nonnegative().max(100_000_000),
  terms: z.number().int().min(0).max(365),
  responsible: z.string().trim().min(2).max(80),
  taxId: z.string().trim().max(40).optional(),
});
export type CreditAccountDto = z.infer<typeof creditAccountSchema>;

export const creditStatusSchema = z.object({ status: z.enum(["Actif", "Suspendu"]) });
export type CreditStatusDto = z.infer<typeof creditStatusSchema>;

export const accountPaymentSchema = z.object({
  clientRequestId: z.string().trim().min(8).max(80),
  method: z.enum(["Cash HTG", "Cash USD", "Carte bancaire", "MonCash", "NatCash", "Chèque", "Virement"]),
  currency: z.enum(["HTG", "USD"]).default("HTG"),
  amount: z.number().positive().max(100_000_000),
  reference: z.string().trim().min(2).max(80),
});
export type AccountPaymentDto = z.infer<typeof accountPaymentSchema>;

// --- Annulations et approbations (étape 3c) ---------------------------------

export const CORMIER_VOID_REASONS = [
  "Erreur de saisie",
  "Client a changé d'avis",
  "Produit indisponible",
  "Problème qualité",
  "Retard de service",
  "Courtoisie direction",
  "Correction facturation (produit servi)",
  "Produit conservé / réaffecté (sans perte confirmée)",
  "Produit jeté / détruit (perte confirmée)",
] as const;

/** On-site PIN of a manager, or an approval already granted from another device. */
export const approvalProofSchema = z.union([
  z.object({ approverId: z.string().min(1), pin: z.string().regex(/^\d{4,8}$/) }),
  z.object({ requestId: z.string().min(1) }),
]);
export type ApprovalProof = z.infer<typeof approvalProofSchema>;

export const posVoidSchema = z.object({
  target: z.union([
    z.object({ lineId: z.string().min(1), qty: z.number().int().positive().max(500) }),
    z.object({ roundId: z.string().min(1) }),
    z.object({ ticketId: z.string().min(1) }),
  ]),
  reason: z.enum(CORMIER_VOID_REASONS),
  comment: z.string().trim().max(200).optional(),
  approval: approvalProofSchema.optional(),
});
export type PosVoidDto = z.infer<typeof posVoidSchema>;

export const posTransferSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  /** Order item ids to move; absent = the whole fiche. */
  lines: z.array(z.string().min(1)).min(1).max(100).optional(),
  approval: approvalProofSchema.optional(),
});
export type PosTransferDto = z.infer<typeof posTransferSchema>;

export const posCompSchema = z.object({
  target: z.object({ lineId: z.string().min(1), qty: z.number().int().positive().max(500) }),
  reason: z.string().trim().min(2).max(120),
  approval: approvalProofSchema.optional(),
});
export type PosCompDto = z.infer<typeof posCompSchema>;

export const posRefundSchema = z.object({
  clientRequestId: z.string().trim().min(8).max(80),
  invoiceNo: z.string().min(1).max(40),
  amount: z.number().positive().max(100_000_000),
  method: z.enum(["Cash HTG", "Carte bancaire", "MonCash", "Avoir client"]),
  reason: z.string().trim().min(2).max(160),
  approval: approvalProofSchema.optional(),
});
export type PosRefundDto = z.infer<typeof posRefundSchema>;

// --- Étape 4b : mouvements du store (D-022) ---
const qty3 = z.number().positive().max(1_000_000);
export const stockRequestCreateSchema = z.object({
  clientRequestId: z.string().trim().min(8).max(100),
  ingredientId: z.string().min(1).max(60),
  fromPlace: z.string().trim().min(1).max(60),
  toPlace: z.string().trim().min(1).max(60),
  quantity: qty3,
});
export type StockRequestCreateDto = z.infer<typeof stockRequestCreateSchema>;
export const stockRequestStepSchema = z.object({
  action: z.enum(["approve", "prepare", "dispatch", "receive", "reject"]),
  quantity: qty3.optional(),
  reason: z.string().trim().min(2).max(200).optional(),
});
export type StockRequestStepDto = z.infer<typeof stockRequestStepSchema>;
export const stockWasteSchema = z.object({
  clientRequestId: z.string().trim().min(8).max(100),
  ingredientId: z.string().min(1).max(60),
  place: z.string().trim().min(1).max(60),
  quantity: qty3,
  reason: z.string().trim().min(2).max(120),
});
export type StockWasteDto = z.infer<typeof stockWasteSchema>;
export const stockCountSchema = z.object({
  clientRequestId: z.string().trim().min(8).max(100),
  place: z.string().trim().min(1).max(60),
  lines: z
    .array(z.object({ ingredientId: z.string().min(1).max(60), counted: z.number().min(0).max(1_000_000) }))
    .min(1)
    .max(500),
  approval: approvalProofSchema.optional(),
});
export type StockCountDto = z.infer<typeof stockCountSchema>;
export const voidReviewSchema = z.object({
  decision: z.enum(["waste", "keep"]),
  reason: z.string().trim().min(2).max(200),
});
export type VoidReviewDto = z.infer<typeof voidReviewSchema>;

// --- Étape 4c : règles de stock et production (D-023) ---
export const stockRuleSchema = z.object({
  type: z.enum(["recipe", "direct", "none"]),
  lines: z.array(z.tuple([z.string().min(1).max(60), z.number().positive().max(100_000)])).max(40),
  reason: z.string().trim().min(3).max(200),
});
export type StockRuleDto = z.infer<typeof stockRuleSchema>;
export const productionSchema = z.object({
  clientRequestId: z.string().trim().min(8).max(100),
  ingredientId: z.string().min(1).max(60),
  quantity: z.number().positive().max(100_000),
  expiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type ProductionDto = z.infer<typeof productionSchema>;

// --- Étape 4e : transformations (D-025) ---
export const transformRunSchema = z.object({
  clientRequestId: z.string().trim().min(8).max(100),
  quantity: z.number().positive().max(100_000),
  amounts: z.array(z.number().min(0).max(100_000)).min(1).max(10),
  reason: z.string().trim().max(200).optional(),
});
export type TransformRunDto = z.infer<typeof transformRunSchema>;
export const transformValidateSchema = z.object({ approval: approvalProofSchema.optional() });
export type TransformValidateDto = z.infer<typeof transformValidateSchema>;
export const transformRejectSchema = z.object({ reason: z.string().trim().min(2).max(200) });
export type TransformRejectDto = z.infer<typeof transformRejectSchema>;
export const transformSettingsSchema = z.object({
  tolerance: z.number().min(0).max(50),
  maxHours: z.number().int().min(1).max(720),
  place: z.string().trim().min(1).max(60),
});
export type TransformSettingsDto = z.infer<typeof transformSettingsSchema>;

// --- Étape 4f-1 : réceptions (D-026) ---
export const receptionSchema = z.object({
  clientRequestId: z.string().trim().min(8).max(100),
  supplierId: z.string().min(1).max(60),
  purchaseOrderId: z.string().min(1).max(60).optional(),
  invoiceNo: z.string().trim().max(60).optional(),
  lines: z
    .array(
      z.object({
        ingredientId: z.string().min(1).max(60),
        delivered: z.number().min(0).max(1_000_000),
        rejected: z.number().min(0).max(1_000_000).default(0),
        unitCost: z.number().min(0).max(100_000_000).optional(),
        lot: z.string().trim().max(40).optional(),
        expiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      }),
    )
    .min(1)
    .max(60),
});
export type ReceptionDto = z.infer<typeof receptionSchema>;

// --- Étape 4f-2 : achats (D-027) ---
const rid = z.string().trim().min(8).max(100);
export const purchaseRequestCreateSchema = z.object({
  clientRequestId: rid,
  department: z.string().trim().min(1).max(60),
  priority: z.enum(["Normale", "Haute", "Urgente"]),
  budget: z.number().min(0).max(100_000_000).optional(),
  notes: z.string().trim().max(300).optional(),
  lines: z
    .array(z.object({ ingredientId: z.string().min(1).max(60), quantity: z.number().positive().max(1_000_000) }))
    .min(1)
    .max(40),
});
export type PurchaseRequestCreateDto = z.infer<typeof purchaseRequestCreateSchema>;
export const purchaseRequestDecisionSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  reason: z.string().trim().min(2).max(200).optional(),
});
export type PurchaseRequestDecisionDto = z.infer<typeof purchaseRequestDecisionSchema>;
export const quotationCreateSchema = z.object({
  clientRequestId: rid,
  supplierId: z.string().min(1).max(60),
  leadDays: z.number().int().min(0).max(365),
  terms: z.string().trim().max(60).optional(),
  prices: z
    .array(z.object({ ingredientId: z.string().min(1).max(60), unitPrice: z.number().min(0).max(100_000_000) }))
    .min(1)
    .max(40),
});
export type QuotationCreateDto = z.infer<typeof quotationCreateSchema>;
export const purchaseOrderFromRequestSchema = z.object({
  clientRequestId: rid,
  quotationId: z.string().min(1).max(60).optional(),
  supplierId: z.string().min(1).max(60).optional(),
  prices: z
    .array(z.object({ ingredientId: z.string().min(1).max(60), unitPrice: z.number().min(0).max(100_000_000) }))
    .max(40)
    .optional(),
  expectedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
export type PurchaseOrderFromRequestDto = z.infer<typeof purchaseOrderFromRequestSchema>;
export const cormierSupplierInvoiceSchema = z.object({
  clientRequestId: rid,
  invoiceNo: z.string().trim().min(1).max(60),
  invoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  amount: z.number().positive().max(1_000_000_000),
});
export type CormierSupplierInvoiceDto = z.infer<typeof cormierSupplierInvoiceSchema>;
export const cormierSupplierPaymentSchema = z.object({
  clientRequestId: rid,
  amount: z.number().positive().max(1_000_000_000),
  method: z.enum(["Virement", "Chèque", "Espèces (trésorerie)", "MonCash"]),
  reference: z.string().trim().max(60).optional(),
});
export type CormierSupplierPaymentDto = z.infer<typeof cormierSupplierPaymentSchema>;

export const approvalRequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("void"),
    label: z.string().trim().min(2).max(120),
    payload: posVoidSchema.omit({ approval: true }),
  }),
  z.object({
    action: z.literal("transfer"),
    label: z.string().trim().min(2).max(120),
    payload: posTransferSchema.omit({ approval: true }),
  }),
  z.object({
    action: z.literal("comp"),
    label: z.string().trim().min(2).max(120),
    payload: posCompSchema.omit({ approval: true }),
  }),
  z.object({
    action: z.literal("refund"),
    label: z.string().trim().min(2).max(120),
    payload: posRefundSchema.omit({ approval: true, clientRequestId: true }),
  }),
  z.object({
    action: z.literal("transform"),
    label: z.string().trim().min(2).max(120),
    payload: z.object({ runId: z.string().min(1).max(60) }),
  }),
  z.object({
    action: z.literal("count"),
    label: z.string().trim().min(2).max(120),
    payload: stockCountSchema.omit({ approval: true, clientRequestId: true }),
  }),
]);
export type ApprovalRequestDto = z.infer<typeof approvalRequestSchema>;

export const approvalDecisionSchema = z.object({ decision: z.enum(["approved", "rejected"]) });
export type ApprovalDecisionDto = z.infer<typeof approvalDecisionSchema>;
