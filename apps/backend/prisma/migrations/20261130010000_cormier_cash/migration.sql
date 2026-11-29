-- Cormier RMS — caisse : sessions (fonds, comptage, écart) et mouvements en HTG / USD.
CREATE TABLE "cormier_cash_sessions" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "register" TEXT NOT NULL DEFAULT 'Caisse 1',
    "cashierId" TEXT NOT NULL,
    "openedById" TEXT NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "floatHtg" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "floatUsd" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "closedAt" TIMESTAMP(3),
    "closedById" TEXT,
    "expectedHtg" DECIMAL(14,2),
    "expectedUsd" DECIMAL(14,2),
    "countedHtg" DECIMAL(14,2),
    "countedUsd" DECIMAL(14,2),
    "varianceReason" TEXT,
    "approvedById" TEXT,
    CONSTRAINT "cormier_cash_sessions_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "cormier_cash_movements" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "currency" TEXT,
    "amount" DECIMAL(14,2),
    "reason" TEXT NOT NULL,
    "byId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cormier_cash_movements_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "cormier_payments" ADD COLUMN "cashSessionId" TEXT;

CREATE INDEX "cormier_cash_sessions_branchId_register_closedAt_idx" ON "cormier_cash_sessions"("branchId", "register", "closedAt");
-- Une seule session ouverte par caisse.
CREATE UNIQUE INDEX "cormier_cash_sessions_one_open" ON "cormier_cash_sessions"("branchId", "register") WHERE "closedAt" IS NULL;
CREATE INDEX "cormier_cash_movements_sessionId_idx" ON "cormier_cash_movements"("sessionId");

ALTER TABLE "cormier_cash_movements" ADD CONSTRAINT "cormier_cash_movements_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "cormier_cash_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cormier_payments" ADD CONSTRAINT "cormier_payments_cashSessionId_fkey" FOREIGN KEY ("cashSessionId") REFERENCES "cormier_cash_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
