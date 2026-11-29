-- Cormier RMS — POS extensions (D-013): menu display data, customer profile, POS rounds.
CREATE TABLE "cormier_menu_meta" (
    "menuItemId" TEXT NOT NULL,
    "family" TEXT NOT NULL,
    "subcategory" TEXT,
    "art" TEXT,
    "weekend" BOOLEAN NOT NULL DEFAULT false,
    "unit" TEXT,
    "included" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "cormier_menu_meta_pkey" PRIMARY KEY ("menuItemId")
);

CREATE TABLE "cormier_customer_profiles" (
    "customerId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "room" TEXT,
    "idDocType" TEXT,
    "idDocNumber" TEXT,
    "creditLimit" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "cormier_customer_profiles_pkey" PRIMARY KEY ("customerId")
);

CREATE TABLE "cormier_rounds" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "orderId" TEXT,
    "number" INTEGER NOT NULL,
    "hold" BOOLEAN NOT NULL DEFAULT false,
    "heldItems" JSONB,
    "orderItemIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "serviceZoneId" TEXT,
    "createdById" TEXT NOT NULL,
    "clientRequestId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),
    CONSTRAINT "cormier_rounds_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "cormier_customer_profiles_branchId_code_key" ON "cormier_customer_profiles"("branchId", "code");
CREATE UNIQUE INDEX "cormier_rounds_branchId_number_key" ON "cormier_rounds"("branchId", "number");
CREATE UNIQUE INDEX "cormier_rounds_branchId_clientRequestId_key" ON "cormier_rounds"("branchId", "clientRequestId");
CREATE INDEX "cormier_rounds_branchId_customerId_idx" ON "cormier_rounds"("branchId", "customerId");
CREATE INDEX "cormier_rounds_orderId_idx" ON "cormier_rounds"("orderId");

ALTER TABLE "cormier_menu_meta" ADD CONSTRAINT "cormier_menu_meta_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cormier_customer_profiles" ADD CONSTRAINT "cormier_customer_profiles_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cormier_rounds" ADD CONSTRAINT "cormier_rounds_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
