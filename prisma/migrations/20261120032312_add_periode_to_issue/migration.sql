-- AlterTable
ALTER TABLE "Issue" ADD COLUMN     "periodeId" TEXT;

-- CreateIndex
CREATE INDEX "Issue_periodeId_idx" ON "Issue"("periodeId");

-- AddForeignKey
ALTER TABLE "Issue" ADD CONSTRAINT "Issue_periodeId_fkey" FOREIGN KEY ("periodeId") REFERENCES "Periode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill tiket lama dari periode lab terkait agar tetap muncul pada filter periode
UPDATE "Issue" AS i
SET "periodeId" = l."periodeId"
FROM "Lab" AS l
WHERE i."labId" = l."id"
  AND i."periodeId" IS NULL
  AND l."periodeId" IS NOT NULL;

