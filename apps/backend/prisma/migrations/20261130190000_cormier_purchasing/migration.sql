-- Cormier RMS étape 4f-2 : demandes d'achat, cotations, bons, factures et paiements fournisseurs (D-027).
CREATE TABLE "cormier_purchase_request_meta" (
    "purchaseRequestId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "department" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "budget" DECIMAL(14,2),
    "rejectReason" TEXT,
    "clientRequestId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cormier_purchase_request_meta_pkey" PRIMARY KEY ("purchaseRequestId")
);
CREATE UNIQUE INDEX "cormier_purchase_request_meta_branchId_number_key" ON "cormier_purchase_request_meta"("branchId", "number");
CREATE UNIQUE INDEX "cormier_purchase_request_meta_branchId_clientRequestId_key" ON "cormier_purchase_request_meta"("branchId", "clientRequestId");

CREATE TABLE "cormier_quotation_meta" (
    "quotationId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "purchaseRequestId" TEXT NOT NULL,
    "leadDays" INTEGER NOT NULL DEFAULT 1,
    "terms" TEXT,
    "clientRequestId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cormier_quotation_meta_pkey" PRIMARY KEY ("quotationId")
);
CREATE UNIQUE INDEX "cormier_quotation_meta_branchId_clientRequestId_key" ON "cormier_quotation_meta"("branchId", "clientRequestId");
CREATE INDEX "cormier_quotation_meta_purchaseRequestId_idx" ON "cormier_quotation_meta"("purchaseRequestId");

CREATE TABLE "cormier_purchase_order_meta" (
    "purchaseOrderId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "purchaseRequestId" TEXT,
    "quotationId" TEXT,
    "withoutQuote" BOOLEAN NOT NULL DEFAULT false,
    "clientRequestId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cormier_purchase_order_meta_pkey" PRIMARY KEY ("purchaseOrderId")
);
CREATE UNIQUE INDEX "cormier_purchase_order_meta_branchId_clientRequestId_key" ON "cormier_purchase_order_meta"("branchId", "clientRequestId");

CREATE TABLE "cormier_invoice_matches" (
    "supplierInvoiceId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "receptionId" TEXT NOT NULL,
    "receivedValue" DECIMAL(14,2) NOT NULL,
    "gap" DECIMAL(14,2) NOT NULL,
    "clientRequestId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cormier_invoice_matches_pkey" PRIMARY KEY ("supplierInvoiceId")
);
CREATE UNIQUE INDEX "cormier_invoice_matches_receptionId_key" ON "cormier_invoice_matches"("receptionId");
CREATE UNIQUE INDEX "cormier_invoice_matches_branchId_clientRequestId_key" ON "cormier_invoice_matches"("branchId", "clientRequestId");

CREATE TABLE "cormier_supplier_payment_meta" (
    "supplierPaymentId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "clientRequestId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cormier_supplier_payment_meta_pkey" PRIMARY KEY ("supplierPaymentId")
);
CREATE UNIQUE INDEX "cormier_supplier_payment_meta_branchId_clientRequestId_key" ON "cormier_supplier_payment_meta"("branchId", "clientRequestId");
