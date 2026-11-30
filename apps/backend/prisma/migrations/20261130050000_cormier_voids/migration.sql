-- Cormier RMS — approbations à distance et annulations d'articles (étape 3c).
CREATE TABLE "cormier_approvals" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "targetKey" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "requestedById" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cormier_approvals_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "cormier_approvals_branchId_status_createdAt_idx" ON "cormier_approvals"("branchId", "status", "createdAt");

CREATE TABLE "cormier_voids" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderItemId" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "comment" TEXT,
    "kitchenStatus" TEXT NOT NULL,
    "loss" BOOLEAN NOT NULL,
    "requestedById" TEXT NOT NULL,
    "approvedById" TEXT NOT NULL,
    "approvalMode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cormier_voids_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "cormier_voids_branchId_createdAt_idx" ON "cormier_voids"("branchId", "createdAt");
CREATE INDEX "cormier_voids_orderId_idx" ON "cormier_voids"("orderId");
