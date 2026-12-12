import { Body, Controller, Get, Header, Put, Req, UseGuards } from "@nestjs/common";
import { StoreSettingsUpdateBody } from "@shopbns/types";
import type { Request } from "express";
import { FullAdminSessionGuard } from "../auth/full-admin-session.guard";
import { parseWith } from "../core/validation/parse";
import { SettingsService } from "./settings.service";

@Controller("admin/settings")
@UseGuards(FullAdminSessionGuard)
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @Header("Cache-Control", "no-store")
  get() {
    return this.settings.get();
  }

  @Put()
  update(@Body() body: unknown, @Req() req: Request) {
    return this.settings.update(
      parseWith(StoreSettingsUpdateBody, body),
      req.adminSession!.adminId,
    );
  }
}
