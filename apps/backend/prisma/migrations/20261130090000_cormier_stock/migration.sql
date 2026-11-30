-- Cormier RMS étape 4a : déduction du stock à l'envoi, par emplacement du centre de préparation (D-021).
CREATE TABLE "cormier_stock_usage" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderItemId" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "ingredientId" TEXT NOT NULL,
    "locationId" TEXT,
    "perUnit" DECIMAL(12,4) NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "returned" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "unitCost" DECIMAL(12,4) NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cormier_stock_usage_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cormier_stock_usage_orderItemId_ingredientId_key" ON "cormier_stock_usage"("orderItemId", "ingredientId");
CREATE INDEX "cormier_stock_usage_branchId_createdAt_idx" ON "cormier_stock_usage"("branchId", "createdAt");
CREATE INDEX "cormier_stock_usage_roundId_idx" ON "cormier_stock_usage"("roundId");
