-- Cormier RMS — service zones (Plage, Terrasse, Restaurant, Bar, Chambre…).
-- An order may carry a zone; the table stays optional.

-- CreateTable
CREATE TABLE "service_zones" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_zones_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "orders" ADD COLUMN "serviceZoneId" TEXT;

-- CreateIndex
CREATE INDEX "service_zones_branchId_isActive_idx" ON "service_zones"("branchId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "service_zones_branchId_name_key" ON "service_zones"("branchId", "name");

-- CreateIndex
CREATE INDEX "orders_serviceZoneId_idx" ON "orders"("serviceZoneId");

-- AddForeignKey
ALTER TABLE "service_zones" ADD CONSTRAINT "service_zones_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_serviceZoneId_fkey" FOREIGN KEY ("serviceZoneId") REFERENCES "service_zones"("id") ON DELETE NO ACTION ON UPDATE CASCADE;
