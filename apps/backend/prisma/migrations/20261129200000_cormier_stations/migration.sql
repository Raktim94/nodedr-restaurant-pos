-- Cormier RMS — enrolled shared stations for PIN sign-in (D-007).

-- CreateTable
CREATE TABLE "cormier_stations" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "serial" TEXT NOT NULL,
    "model" TEXT,
    "location" TEXT,
    "tokenHash" TEXT NOT NULL,
    "enrolledById" TEXT NOT NULL,
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "revokedById" TEXT,

    CONSTRAINT "cormier_stations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cormier_stations_tokenHash_key" ON "cormier_stations"("tokenHash");

-- CreateIndex
CREATE INDEX "cormier_stations_branchId_idx" ON "cormier_stations"("branchId");

-- CreateIndex
CREATE UNIQUE INDEX "cormier_stations_restaurantId_serial_key" ON "cormier_stations"("restaurantId", "serial");

-- AddForeignKey
ALTER TABLE "cormier_stations" ADD CONSTRAINT "cormier_stations_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
