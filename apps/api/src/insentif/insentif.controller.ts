import { Body, Controller, Delete, Get, Param, Put, Query, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { InsentifService } from "./insentif.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";

@Controller("insentif")
@UseGuards(JwtAuthGuard, RolesGuard)
export class InsentifController {
  constructor(private svc: InsentifService) {}

  @Get("rates")
  @Roles("KAPRODI", "DEKAN")
  rates(@Query() q: any, @Req() req: Request) {
    return this.svc.rates((req as any).user, q);
  }

  @Put("rates")
  @Roles("KAPRODI")
  upsertRate(@Body() body: any, @Req() req: Request) {
    return this.svc.upsertRate((req as any).user, body);
  }

  @Delete("rates/:id")
  @Roles("KAPRODI")
  removeRate(@Param("id") id: string, @Req() req: Request) {
    return this.svc.removeRate((req as any).user, id);
  }

  @Get("rekap")
  @Roles("KAPRODI", "DEKAN", "ADMIN_SYSTEM", "LEADER", "INSTRUKTUR", "ASISTEN_DOSEN")
  rekap(@Query() q: any, @Req() req: Request) {
    return this.svc.rekap((req as any).user, q);
  }
}
