import { Injectable, BadRequestException, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";

const MAX_LIMIT = 500;

@Injectable()
export class SystemBugService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  findAll(q: { status?: string; severity?: string; page?: string; limit?: string; search?: string }) {
    const where: any = {};
    if (q.status) where.status = q.status;
    if (q.severity) where.severity = q.severity;
    if (q.search) {
      where.OR = [
        { title: { contains: q.search, mode: "insensitive" } },
        { description: { contains: q.search, mode: "insensitive" } },
        { errorMessage: { contains: q.search, mode: "insensitive" } },
        { page: { contains: q.search, mode: "insensitive" } },
      ];
    }
    const page = Math.max(1, Number(q.page) || 1);
    const limit = Math.min(MAX_LIMIT, Math.max(1, Number(q.limit) || 100));
    return this.prisma.systemBug.findMany({
      where,
      include: {
        reporter: { select: { nama: true, email: true, role: true } },
        resolver: { select: { nama: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    });
  }

  countByStatus() {
    return this.prisma.systemBug.groupBy({
      by: ["status"],
      _count: { _all: true },
    });
  }

  countBySeverity() {
    return this.prisma.systemBug.groupBy({
      by: ["severity"],
      _count: { _all: true },
    });
  }

  findOne(id: string) {
    return this.prisma.systemBug.findUnique({
      where: { id },
      include: {
        reporter: { select: { nama: true, email: true, role: true } },
        resolver: { select: { nama: true, email: true } },
      },
    });
  }

  async create(data: any, actorId?: string) {
    const validSeverities = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
    const severity = validSeverities.includes(data.severity?.toUpperCase()) ? data.severity.toUpperCase() : "MEDIUM";

    const bug = await this.prisma.systemBug.create({
      data: {
        title: data.title,
        description: data.description,
        severity,
        page: data.page || null,
        errorMessage: data.errorMessage || null,
        stackTrace: data.stackTrace || null,
        reportedBy: actorId || null,
        reportedByName: data.reportedByName || null,
      },
      include: {
        reporter: { select: { nama: true, email: true, role: true } },
      },
    });

    if (actorId) {
      await this.audit.log({
        actorId,
        action: "REPORT_SYSTEM_BUG",
        objectType: "SystemBug",
        objectId: bug.id,
        newValue: bug,
      });
    }
    return bug;
  }

  async updateStatus(id: string, status: string, actorId: string) {
    const validStatuses = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"];
    if (!validStatuses.includes(status.toUpperCase())) {
      throw new BadRequestException("Status tidak valid");
    }
    const before = await this.prisma.systemBug.findUnique({ where: { id } });
    if (!before) throw new NotFoundException("Bug tidak ditemukan");

    const updateData: any = { status: status.toUpperCase() };
    if (status.toUpperCase() === "RESOLVED" || status.toUpperCase() === "CLOSED") {
      updateData.resolvedAt = new Date();
      updateData.resolvedBy = actorId;
    }

    const bug = await this.prisma.systemBug.update({
      where: { id },
      data: updateData,
      include: {
        reporter: { select: { nama: true, email: true, role: true } },
        resolver: { select: { nama: true, email: true } },
      },
    });

    await this.audit.log({
      actorId,
      action: "UPDATE_SYSTEM_BUG_STATUS",
      objectType: "SystemBug",
      objectId: id,
      oldValue: { status: before.status },
      newValue: { status: bug.status },
    });
    return bug;
  }

  async addResolutionNote(id: string, note: string, actorId: string) {
    const before = await this.prisma.systemBug.findUnique({ where: { id } });
    if (!before) throw new NotFoundException("Bug tidak ditemukan");

    const bug = await this.prisma.systemBug.update({
      where: { id },
      data: {
        resolutionNote: note,
        status: before.status === "OPEN" ? "RESOLVED" : before.status,
        resolvedAt: new Date(),
        resolvedBy: actorId,
      },
      include: {
        resolver: { select: { nama: true, email: true } },
      },
    });

    await this.audit.log({
      actorId,
      action: "RESOLVE_SYSTEM_BUG",
      objectType: "SystemBug",
      objectId: id,
      oldValue: { status: before.status, resolutionNote: before.resolutionNote },
      newValue: { status: bug.status, resolutionNote: note },
    });
    return bug;
  }

  async remove(id: string, actorId: string) {
    const before = await this.prisma.systemBug.findUnique({ where: { id } });
    if (!before) throw new NotFoundException("Bug tidak ditemukan");

    await this.prisma.systemBug.delete({ where: { id } });

    await this.audit.log({
      actorId,
      action: "DELETE_SYSTEM_BUG",
      objectType: "SystemBug",
      objectId: id,
      oldValue: before,
    });
    return { ok: true };
  }
}
