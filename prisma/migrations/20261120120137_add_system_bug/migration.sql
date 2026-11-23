-- CreateEnum
CREATE TYPE "BugSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "BugStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');

-- CreateTable
CREATE TABLE "SystemBug" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "severity" "BugSeverity" NOT NULL DEFAULT 'MEDIUM',
    "status" "BugStatus" NOT NULL DEFAULT 'OPEN',
    "page" TEXT,
    "errorMessage" TEXT,
    "stackTrace" TEXT,
    "reportedBy" TEXT,
    "reportedByName" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resolvedBy" TEXT,
    "resolutionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SystemBug_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SystemBug_status_idx" ON "SystemBug"("status");

-- CreateIndex
CREATE INDEX "SystemBug_severity_idx" ON "SystemBug"("severity");

-- CreateIndex
CREATE INDEX "SystemBug_createdAt_idx" ON "SystemBug"("createdAt");

-- AddForeignKey
ALTER TABLE "SystemBug" ADD CONSTRAINT "SystemBug_reportedBy_fkey" FOREIGN KEY ("reportedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SystemBug" ADD CONSTRAINT "SystemBug_resolvedBy_fkey" FOREIGN KEY ("resolvedBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
