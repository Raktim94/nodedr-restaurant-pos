-- Cormier RMS étape 4f-1 : fournisseurs et réceptions (D-026).
CREATE TABLE "cormier_supplier_meta" (
    "supplierId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "category" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'HTG',
    "terms" TEXT,
    "leadDays" INTEGER NOT NULL DEFAULT 1,
    "rating" DECIMAL(3,1),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "cormier_supplier_meta_pkey" PRIMARY KEY ("supplierId")
);
CREATE INDEX "cormier_supplier_meta_branchId_idx" ON "cormier_supplier_meta"("branchId");

CREATE TABLE "cormier_receptions" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "goodsReceiptId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "purchaseOrderId" TEXT,
    "invoiceNo" TEXT,
    "lines" JSONB NOT NULL,
    "priceGaps" JSONB NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL,
    "clientRequestId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cormier_receptions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cormier_receptions_goodsReceiptId_key" ON "cormier_receptions"("goodsReceiptId");
CREATE UNIQUE INDEX "cormier_receptions_branchId_number_key" ON "cormier_receptions"("branchId", "number");
CREATE UNIQUE INDEX "cormier_receptions_branchId_clientRequestId_key" ON "cormier_receptions"("branchId", "clientRequestId");
CREATE UNIQUE INDEX "cormier_receptions_branchId_supplierId_invoiceNo_key" ON "cormier_receptions"("branchId", "supplierId", "invoiceNo");
CREATE INDEX "cormier_receptions_branchId_createdAt_idx" ON "cormier_receptions"("branchId", "createdAt");
