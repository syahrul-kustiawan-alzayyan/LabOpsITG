-- Tarif insentif instruktur dan asisten dosen per pertemuan.
-- Scope: default prodi + periode, dengan override opsional per mata kuliah.
CREATE TABLE "IncentiveRate" (
    "id" TEXT NOT NULL,
    "prodiId" TEXT NOT NULL,
    "mataKuliahId" TEXT,
    "periodeId" TEXT NOT NULL,
    "peran" "ApplicantType" NOT NULL,
    "nominalPerPertemuan" INTEGER NOT NULL,
    "scopeKey" TEXT NOT NULL,
    "createdBy" TEXT,
    "updatedBy" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "IncentiveRate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "IncentiveRate_scopeKey_key" ON "IncentiveRate"("scopeKey");
CREATE INDEX "IncentiveRate_prodiId_periodeId_idx" ON "IncentiveRate"("prodiId", "periodeId");
CREATE INDEX "IncentiveRate_mataKuliahId_idx" ON "IncentiveRate"("mataKuliahId");

ALTER TABLE "IncentiveRate" ADD CONSTRAINT "IncentiveRate_prodiId_fkey" FOREIGN KEY ("prodiId") REFERENCES "Prodi"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IncentiveRate" ADD CONSTRAINT "IncentiveRate_mataKuliahId_fkey" FOREIGN KEY ("mataKuliahId") REFERENCES "MataKuliah"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "IncentiveRate" ADD CONSTRAINT "IncentiveRate_periodeId_fkey" FOREIGN KEY ("periodeId") REFERENCES "Periode"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
