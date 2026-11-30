-- Cormier RMS étape 4b : demandes internes, pertes, comptages, sort des articles annulés (D-022).
ALTER TABLE "cormier_voids" ADD COLUMN "disposition" TEXT,
  ADD COLUMN "reviewStatus" TEXT,
  ADD COLUMN "reviewReason" TEXT,
  ADD COLUMN "reviewedById" TEXT,
  ADD COLUMN "reviewedAt" TIMESTAMP(3);

CREATE TABLE "cormier_stock_requests" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "ingredientId" TEXT NOT NULL,
    "fromLocationId" TEXT NOT NULL,
    "toLocationId" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "inTransit" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "received" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL,
    "rejectReason" TEXT,
    "clientRequestId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "approvedById" TEXT,
    "dispatchedById" TEXT,
    "receivedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "cormier_stock_requests_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cormier_stock_requests_branchId_number_key" ON "cormier_stock_requests"("branchId", "number");
CREATE UNIQUE INDEX "cormier_stock_requests_branchId_clientRequestId_key" ON "cormier_stock_requests"("branchId", "clientRequestId");
CREATE INDEX "cormier_stock_requests_branchId_status_idx" ON "cormier_stock_requests"("branchId", "status");

CREATE TABLE "cormier_waste" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "ingredientId" TEXT NOT NULL,
    "locationId" TEXT,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unitCost" DECIMAL(12,4) NOT NULL,
    "reason" TEXT NOT NULL,
    "alreadyDeducted" BOOLEAN NOT NULL DEFAULT false,
    "voidId" TEXT,
    "orderNumber" INTEGER,
    "clientRequestId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cormier_waste_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cormier_waste_branchId_clientRequestId_key" ON "cormier_waste"("branchId", "clientRequestId");
CREATE INDEX "cormier_waste_branchId_createdAt_idx" ON "cormier_waste"("branchId", "createdAt");
CREATE INDEX "cormier_waste_voidId_idx" ON "cormier_waste"("voidId");

CREATE TABLE "cormier_stock_counts" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "locationId" TEXT NOT NULL,
    "lines" JSONB NOT NULL,
    "createdById" TEXT NOT NULL,
    "approvedById" TEXT NOT NULL,
    "approvalMode" TEXT NOT NULL,
    "clientRequestId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cormier_stock_counts_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cormier_stock_counts_branchId_number_key" ON "cormier_stock_counts"("branchId", "number");
CREATE UNIQUE INDEX "cormier_stock_counts_branchId_clientRequestId_key" ON "cormier_stock_counts"("branchId", "clientRequestId");
