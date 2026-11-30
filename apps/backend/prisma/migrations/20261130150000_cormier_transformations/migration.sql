-- Cormier RMS étape 4e : transformations et rendements (D-025).
CREATE TABLE "cormier_transformations" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "locationId" TEXT,
    "outputs" JSONB NOT NULL,
    "tolerance" DECIMAL(6,2) NOT NULL DEFAULT 3,
    "toleranceSet" BOOLEAN NOT NULL DEFAULT false,
    "maxHours" INTEGER NOT NULL DEFAULT 24,
    "lastYield" DECIMAL(10,4),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "cormier_transformations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cormier_transformations_branchId_code_key" ON "cormier_transformations"("branchId", "code");

CREATE TABLE "cormier_transformation_runs" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "transformationId" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "amounts" JSONB NOT NULL,
    "reason" TEXT,
    "recipe" JSONB NOT NULL,
    "status" TEXT NOT NULL,
    "plan" JSONB,
    "rejectReason" TEXT,
    "clientRequestId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "validatedById" TEXT,
    "approvalMode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validatedAt" TIMESTAMP(3),
    CONSTRAINT "cormier_transformation_runs_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cormier_transformation_runs_branchId_number_key" ON "cormier_transformation_runs"("branchId", "number");
CREATE UNIQUE INDEX "cormier_transformation_runs_branchId_clientRequestId_key" ON "cormier_transformation_runs"("branchId", "clientRequestId");
CREATE INDEX "cormier_transformation_runs_branchId_status_idx" ON "cormier_transformation_runs"("branchId", "status");
