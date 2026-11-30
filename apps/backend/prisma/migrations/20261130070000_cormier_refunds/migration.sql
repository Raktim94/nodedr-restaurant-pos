-- Cormier RMS — courtoisies sur une ligne et remboursements (avoirs) (étape 3d).
CREATE TABLE "cormier_comps" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderItemId" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "approvedById" TEXT NOT NULL,
    "approvalMode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cormier_comps_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cormier_comps_orderItemId_key" ON "cormier_comps"("orderItemId");
CREATE INDEX "cormier_comps_branchId_createdAt_idx" ON "cormier_comps"("branchId", "createdAt");
CREATE INDEX "cormier_comps_orderId_idx" ON "cormier_comps"("orderId");

CREATE TABLE "cormier_refunds" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "invoiceNo" TEXT NOT NULL,
    "creditNoteNo" TEXT NOT NULL,
    "amountHtg" DECIMAL(14,2) NOT NULL,
    "method" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "cashSessionId" TEXT,
    "accountId" TEXT,
    "requestedById" TEXT NOT NULL,
    "approvedById" TEXT NOT NULL,
    "approvalMode" TEXT NOT NULL,
    "clientRequestId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cormier_refunds_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cormier_refunds_branchId_creditNoteNo_key" ON "cormier_refunds"("branchId", "creditNoteNo");
CREATE UNIQUE INDEX "cormier_refunds_branchId_clientRequestId_key" ON "cormier_refunds"("branchId", "clientRequestId");
CREATE INDEX "cormier_refunds_orderId_idx" ON "cormier_refunds"("orderId");
CREATE INDEX "cormier_refunds_cashSessionId_idx" ON "cormier_refunds"("cashSessionId");
