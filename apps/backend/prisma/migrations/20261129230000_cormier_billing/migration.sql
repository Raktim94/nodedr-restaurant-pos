-- Cormier RMS — encaissement (D-003, D-004): facture de fiche, paiements multidevise, taux de change.
CREATE TABLE "cormier_order_billing" (
    "orderId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "discType" TEXT,
    "discValue" DECIMAL(12,2),
    "discReason" TEXT,
    "discById" TEXT,
    "exemptTca" BOOLEAN NOT NULL DEFAULT false,
    "exemptSc" BOOLEAN NOT NULL DEFAULT false,
    "exemptReason" TEXT,
    "exemptRef" TEXT,
    "exemptById" TEXT,
    "tipHtg" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "invoiceNo" TEXT,
    "closedAt" TIMESTAMP(3),
    "closedById" TEXT,
    "total" DECIMAL(12,2),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "cormier_order_billing_pkey" PRIMARY KEY ("orderId")
);

CREATE TABLE "cormier_payments" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "rate" DECIMAL(12,4) NOT NULL,
    "amountHtg" DECIMAL(14,2) NOT NULL,
    "reference" TEXT,
    "clientRequestId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cormier_payments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "cormier_exchange_rates" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "rate" DECIMAL(12,4) NOT NULL,
    "setById" TEXT NOT NULL,
    "effectiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cormier_exchange_rates_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "cormier_order_billing_branchId_invoiceNo_key" ON "cormier_order_billing"("branchId", "invoiceNo");
CREATE INDEX "cormier_order_billing_branchId_closedAt_idx" ON "cormier_order_billing"("branchId", "closedAt");
CREATE UNIQUE INDEX "cormier_payments_branchId_clientRequestId_key" ON "cormier_payments"("branchId", "clientRequestId");
CREATE INDEX "cormier_payments_orderId_idx" ON "cormier_payments"("orderId");
CREATE INDEX "cormier_payments_branchId_createdAt_idx" ON "cormier_payments"("branchId", "createdAt");
CREATE INDEX "cormier_exchange_rates_branchId_currency_effectiveAt_idx" ON "cormier_exchange_rates"("branchId", "currency", "effectiveAt");

ALTER TABLE "cormier_order_billing" ADD CONSTRAINT "cormier_order_billing_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cormier_payments" ADD CONSTRAINT "cormier_payments_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
