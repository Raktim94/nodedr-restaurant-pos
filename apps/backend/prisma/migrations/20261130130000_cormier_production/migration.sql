-- Cormier RMS étape 4c : lots de production (D-023).
CREATE TABLE "cormier_production_lots" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "ingredientId" TEXT NOT NULL,
    "locationId" TEXT,
    "quantity" DECIMAL(12,3) NOT NULL,
    "totalCost" DECIMAL(14,2) NOT NULL,
    "unitCost" DECIMAL(12,4) NOT NULL,
    "expiry" DATE NOT NULL,
    "inputs" JSONB NOT NULL,
    "clientRequestId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cormier_production_lots_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cormier_production_lots_branchId_number_key" ON "cormier_production_lots"("branchId", "number");
CREATE UNIQUE INDEX "cormier_production_lots_branchId_clientRequestId_key" ON "cormier_production_lots"("branchId", "clientRequestId");
CREATE INDEX "cormier_production_lots_branchId_createdAt_idx" ON "cormier_production_lots"("branchId", "createdAt");
