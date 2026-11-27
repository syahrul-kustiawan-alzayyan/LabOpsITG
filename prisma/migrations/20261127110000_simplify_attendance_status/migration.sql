-- Status absensi disederhanakan menjadi dua nilai: HADIR, TIDAK_HADIR.
-- Catatan lama TERLAMBAT/IZIN/SAKIT dipetakan ke TIDAK_HADIR.

CREATE TYPE "AttendanceStatus_new" AS ENUM ('HADIR', 'TIDAK_HADIR');

ALTER TABLE "Attendance"
  ALTER COLUMN "status" TYPE "AttendanceStatus_new"
  USING (
    CASE
      WHEN "status"::text = 'HADIR' THEN 'HADIR'
      ELSE 'TIDAK_HADIR'
    END
  )::"AttendanceStatus_new";

DROP TYPE "AttendanceStatus";
ALTER TYPE "AttendanceStatus_new" RENAME TO "AttendanceStatus";
