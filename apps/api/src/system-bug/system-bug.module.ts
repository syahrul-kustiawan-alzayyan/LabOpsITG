import { Module } from "@nestjs/common";
import { SystemBugService } from "./system-bug.service";
import { SystemBugController } from "./system-bug.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { RolesGuard } from "../auth/roles.guard";

@Module({
  imports: [PrismaModule, AuditModule, AuthModule],
  controllers: [SystemBugController],
  providers: [SystemBugService, RolesGuard],
  exports: [SystemBugService],
})
export class SystemBugModule {}
