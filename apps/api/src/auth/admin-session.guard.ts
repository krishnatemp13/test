import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";
import { EnvService } from "../core/config/env.service";
import { PrismaService } from "../core/prisma/prisma.service";
import { SessionService } from "./session.service";

@Injectable()
export class AdminSessionGuard implements CanActivate {
  constructor(
    private readonly env: EnvService,
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const id = req.cookies?.[this.env.sessionCookieName] as string | undefined;

    if (id === undefined) {
      throw new UnauthorizedException({
        code: "ADMIN_SESSION_REQUIRED",
        message: "Administrator sign-in is required.",
      });
    }

    const session = await this.sessions.readSession(id);
    if (session === null) {
      throw new UnauthorizedException({
        code: "ADMIN_SESSION_EXPIRED",
        message: "Your session has expired.",
      });
    }

    const admin = await this.prisma.adminUser.findUnique({
      where: { id: session.adminId },
      select: { status: true, totpConfirmed: true },
    });

    if (admin === null || admin.status !== "ACTIVE") {
      throw new ForbiddenException({
        code: "ADMIN_DISABLED",
        message: "This administrator account is disabled.",
      });
    }
    if (session.localPasswordOnly && admin.totpConfirmed) {
      throw new UnauthorizedException({
        code: "ADMIN_SESSION_EXPIRED",
        message: "Sign in again to use two-factor authentication.",
      });
    }

    req.adminSession = session;
    req.adminSessionId = id;
    return true;
  }
}
