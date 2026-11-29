-- Cormier RMS — comptes de crédit et prépayés (étape 3b).
ALTER TABLE "cormier_customer_profiles" ADD COLUMN "creditStatus" TEXT,
  ADD COLUMN "creditTerms" INTEGER,
  ADD COLUMN "creditResponsible" TEXT,
  ADD COLUMN "creditOpenedById" TEXT,
  ADD COLUMN "creditOpenedAt" TIMESTAMP(3);
ALTER TABLE "cormier_payments" ADD COLUMN "accountId" TEXT;

CREATE TABLE "cormier_account_entries" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "amountHtg" DECIMAL(14,2) NOT NULL,
    "method" TEXT,
    "currency" TEXT,
    "amount" DECIMAL(14,2),
    "rate" DECIMAL(12,4),
    "ref" TEXT NOT NULL,
    "orderId" TEXT,
    "paymentId" TEXT,
    "cashSessionId" TEXT,
    "clientRequestId" TEXT NOT NULL,
    "byId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cormier_account_entries_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cormier_account_entries_branchId_clientRequestId_key" ON "cormier_account_entries"("branchId", "clientRequestId");
CREATE INDEX "cormier_account_entries_branchId_customerId_createdAt_idx" ON "cormier_account_entries"("branchId", "customerId", "createdAt");
CREATE INDEX "cormier_account_entries_cashSessionId_idx" ON "cormier_account_entries"("cashSessionId");
