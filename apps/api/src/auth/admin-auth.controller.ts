import { Body, Controller, Get, Post, Req, Res, UseGuards } from "@nestjs/common";
import type { Request, Response } from "express";
import { requestIp } from "../core/http/request-ip";
import { parseWith } from "../core/validation/parse";
import { AdminLoginBody, AdminVerify2faBody, AdminConfirm2faBody } from "@shopbns/types";
import { AdminAuthService } from "./admin-auth.service";
import { AdminSessionGuard } from "./admin-session.guard";
import { FullAdminSessionGuard } from "./full-admin-session.guard";
import { SessionService } from "./session.service";
import { PrismaService } from "../core/prisma/prisma.service";

@Controller("admin/auth")
export class AdminAuthController {
  constructor(
    private readonly auth: AdminAuthService,
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
  ) {}

  @Post("login")
  login(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.auth.login(parseWith(AdminLoginBody, body), requestIp(req), res);
  }

  @Post("verify-2fa")
  verify(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    return this.auth.verifyTotp(parseWith(AdminVerify2faBody, body), res);
  }

  @UseGuards(AdminSessionGuard)
  @Post("totp/setup")
  setup(@Req() req: Request) {
    return this.auth.beginTotpSetup(req.adminSession!.adminId);
  }

  @UseGuards(AdminSessionGuard)
  @Post("totp/confirm")
  confirm(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const input = parseWith(AdminConfirm2faBody, body);
    return this.auth.confirmTotp(
      req.adminSession!.adminId,
      input.code,
      res,
      req.adminSessionId,
    );
  }

  @UseGuards(FullAdminSessionGuard)
  @Get("me")
  me(@Req() req: Request) {
    return this.prisma.adminUser.findUniqueOrThrow({
      where: { id: req.adminSession!.adminId },
      select: { id: true, email: true, name: true, role: true, totpConfirmed: true },
    });
  }

  @UseGuards(AdminSessionGuard)
  @Post("logout")
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.sessions.destroySession(req.adminSessionId, res);
    return { status: "ok" };
  }
}
