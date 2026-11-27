import { Module } from "@nestjs/common";
import { InsentifService } from "./insentif.service";
import { InsentifController } from "./insentif.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { RolesGuard } from "../auth/roles.guard";

@Module({
  imports: [PrismaModule, AuditModule, AuthModule],
  controllers: [InsentifController],
  providers: [InsentifService, RolesGuard],
})
export class InsentifModule {}
