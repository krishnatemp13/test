import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  ConflictException,
} from "@nestjs/common";
import type { Response } from "express";
import type { AdminLoginResult } from "@shopbns/types";
import * as argon2 from "argon2";
import { createGuardrails, generateSecret, generateURI, verifySync } from "otplib";
import { PrismaService } from "../core/prisma/prisma.service";
import { EnvService } from "../core/config/env.service";
import { AuditService } from "../audit/audit.service";
import { SessionService } from "./session.service";
import { LoginLimiterService } from "./login-limiter.service";

// Existing enrollments may use the legacy 10-byte secret. New secrets keep otplib's default.
const totpGuardrails = createGuardrails({ MIN_SECRET_BYTES: 10 });

function checkTotp(secret: string, token: string): boolean {
  try {
    return verifySync({ secret, token, epochTolerance: 30, guardrails: totpGuardrails })
      .valid;
  } catch {
    return false;
  }
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface VerifyInput {
  challengeToken: string;
  code: string;
}

@Injectable()
export class AdminAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly env: EnvService,
    private readonly sessions: SessionService,
    private readonly limiter: LoginLimiterService,
    private readonly audit: AuditService,
  ) {}

  async login(input: LoginInput, ip: string, res: Response): Promise<AdminLoginResult> {
    const email = input.email.toLowerCase();
    await this.limiter.assertAllowed(email, ip);

    const admin = await this.prisma.adminUser.findUnique({ where: { email } });
    const valid =
      admin !== null &&
      (await argon2.verify(admin.passwordHash, input.password).catch(() => false));

    if (admin === null || !valid) {
      await this.limiter.recordFailure(email, ip);
      await this.audit.write({
        actorType: "ANONYMOUS",
        action: "ADMIN_LOGIN_FAILED",
        metadata: { ip },
      });
      throw new UnauthorizedException({
        code: "INVALID_CREDENTIALS",
        message: "Email or password is incorrect.",
      });
    }

    if (admin.status !== "ACTIVE") {
      throw new ForbiddenException({
        code: "ADMIN_DISABLED",
        message: "This administrator account is disabled.",
      });
    }

    await this.limiter.clearEmail(email);

    if (this.env.allowLocalPasswordLogin && !admin.totpConfirmed) {
      const { count } = await this.prisma.adminUser.updateMany({
        where: { id: admin.id, status: "ACTIVE", totpConfirmed: false },
        data: { lastLoginAt: new Date(), failedLoginCount: 0, lockedUntil: null },
      });
      if (count !== 1) {
        throw new ConflictException({
          code: "ADMIN_LOGIN_STATE_CHANGED",
          message: "The account changed. Please sign in again.",
        });
      }
      await this.audit.write({
        actorType: "ADMIN",
        actorId: admin.id,
        action: "ADMIN_LOGIN_SUCCEEDED",
        entityType: "AdminUser",
        entityId: admin.id,
        metadata: { method: "local_password_only" },
      });
      await this.sessions.createLocalPasswordSession(res, admin.id);
      return { status: "ok" };
    }

    if (!admin.totpConfirmed || admin.totpSecret === null) {
      await this.sessions.createSession(res, admin.id, true);
      return { status: "totp_setup_required" as const };
    }

    const challengeToken = await this.sessions.createChallenge(admin.id);
    return { status: "totp_required" as const, challengeToken };
  }

  async verifyTotp(input: VerifyInput, res: Response) {
    const challenge = await this.sessions.consumeChallenge(input.challengeToken);
    if (challenge === null) {
      throw new UnauthorizedException({
        code: "INVALID_CHALLENGE",
        message: "The login challenge is invalid or expired.",
      });
    }

    const admin = await this.prisma.adminUser.findUnique({
      where: { id: challenge.adminId },
    });

    const ok =
      admin !== null &&
      admin.totpSecret !== null &&
      admin.totpConfirmed &&
      checkTotp(admin.totpSecret, input.code);

    if (!ok || admin === null) {
      throw new UnauthorizedException({
        code: "INVALID_TOTP",
        message: "The authentication code is invalid.",
      });
    }

    await this.sessions.createSession(res, admin.id, false);
    await this.prisma.adminUser.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date(), failedLoginCount: 0, lockedUntil: null },
    });
    await this.audit.write({
      actorType: "ADMIN",
      actorId: admin.id,
      action: "ADMIN_LOGIN_SUCCEEDED",
      entityType: "AdminUser",
      entityId: admin.id,
    });

    return { status: "ok" as const };
  }

  async beginTotpSetup(adminId: string) {
    const admin = await this.prisma.adminUser.findUniqueOrThrow({
      where: { id: adminId },
    });

    if (admin.totpConfirmed) {
      throw new ConflictException({
        code: "TOTP_ALREADY_CONFIGURED",
        message: "Two-factor authentication is already configured.",
      });
    }

    const secret = admin.totpSecret ?? generateSecret();
    if (admin.totpSecret === null) {
      await this.prisma.adminUser.update({
        where: { id: adminId },
        data: { totpSecret: secret },
      });
    }

    return {
      secret,
      otpauthUrl: generateURI({
        issuer: this.env.totpIssuer,
        label: admin.email,
        secret,
      }),
    };
  }

  async confirmTotp(adminId: string, code: string, res: Response, oldSessionId?: string) {
    const admin = await this.prisma.adminUser.findUniqueOrThrow({
      where: { id: adminId },
    });

    if (admin.totpSecret === null || !checkTotp(admin.totpSecret, code)) {
      throw new UnauthorizedException({
        code: "INVALID_TOTP",
        message: "The authentication code is invalid.",
      });
    }

    await this.prisma.adminUser.update({
      where: { id: adminId },
      data: { totpConfirmed: true, lastLoginAt: new Date() },
    });

    await this.sessions.destroySession(oldSessionId, res);
    await this.sessions.createSession(res, adminId, false);
    await this.audit.write({
      actorType: "ADMIN",
      actorId: adminId,
      action: "ADMIN_TOTP_ENABLED",
      entityType: "AdminUser",
      entityId: adminId,
    });

    return { status: "ok" as const };
  }
}
