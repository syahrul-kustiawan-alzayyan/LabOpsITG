-- Status lamaran disederhanakan menjadi 3 nilai: PROSES, DITERIMA, DITOLAK.
-- DIAJUKAN/DIPROSES/WAWANCARA/CADANGAN dipetakan ke PROSES.

CREATE TYPE "ApplicationStatus_new" AS ENUM ('PROSES', 'DITERIMA', 'DITOLAK');

ALTER TABLE "Application" ALTER COLUMN "status" DROP DEFAULT;

ALTER TABLE "Application"
  ALTER COLUMN "status" TYPE "ApplicationStatus_new"
  USING (
    CASE
      WHEN "status"::text IN ('DITERIMA', 'DITOLAK') THEN "status"::text
      ELSE 'PROSES'
    END
  )::"ApplicationStatus_new";

ALTER TABLE "Application" ALTER COLUMN "status" SET DEFAULT 'PROSES';

DROP TYPE "ApplicationStatus";
ALTER TYPE "ApplicationStatus_new" RENAME TO "ApplicationStatus";
