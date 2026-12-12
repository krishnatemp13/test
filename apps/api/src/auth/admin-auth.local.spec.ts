import type { ExecutionContext } from "@nestjs/common";
import { hash } from "argon2";
import type { Response } from "express";
import type Redis from "ioredis";
import type { AuditService } from "../audit/audit.service";
import type { EnvService } from "../core/config/env.service";
import type { PrismaService } from "../core/prisma/prisma.service";
import { AdminAuthService } from "./admin-auth.service";
import { AdminSessionGuard } from "./admin-session.guard";
import { FullAdminSessionGuard } from "./full-admin-session.guard";
import type { LoginLimiterService } from "./login-limiter.service";
import { SessionService } from "./session.service";

const input = { email: "owner@local.invalid", password: "auth-test-password" };
const ip = "127.0.0.1";
let passwordHash: string;

beforeAll(async () => {
  passwordHash = await hash(input.password);
});

function fixture(allowLocalPasswordLogin: boolean, totpConfirmed = false) {
  const admin = {
    id: "test-admin",
    status: "ACTIVE",
    totpConfirmed,
    totpSecret: totpConfirmed ? "test-secret-already-enrolled" : null,
    passwordHash,
  };
  const admins = {
    findUnique: jest.fn(async () => admin),
    updateMany: jest.fn(async () => ({ count: 1 })),
  };
  const prisma = { adminUser: admins } as unknown as PrismaService;
  const env = {
    allowLocalPasswordLogin,
    sessionCookieName: "test_sid",
    sessionTtlSeconds: 300,
    challengeTtlSeconds: 60,
    cookieSameSite: "lax",
    cookieSecure: false,
  };
  const config = env as unknown as EnvService;
  const state = new Map<string, string>();
  const sessions = new SessionService(
    {
      get: async (key: string) => state.get(key) ?? null,
      set: async (key: string, value: string) => state.set(key, value),
    } as unknown as Redis,
    config,
  );
  const cookie = jest.fn<void, [string, string]>();
  const res = { cookie } as unknown as Response;
  const limiter = {
    assertAllowed: jest.fn(),
    recordFailure: jest.fn(),
    clearEmail: jest.fn(),
  };
  const audit = { write: jest.fn() };
  const auth = new AdminAuthService(
    prisma,
    config,
    sessions,
    limiter as unknown as LoginLimiterService,
    audit as unknown as AuditService,
  );
  const guard = new FullAdminSessionGuard(
    new AdminSessionGuard(config, sessions, prisma),
  );
  const sessionId = () => {
    const id = cookie.mock.calls[0]?.[1];
    if (!id) throw new Error("Expected a session cookie");
    return id;
  };
  const context = () => {
    const req = { cookies: { test_sid: sessionId() } };
    return {
      switchToHttp: () => ({ getRequest: () => req }),
    } as unknown as ExecutionContext;
  };
  return {
    admin,
    admins,
    env,
    cookie,
    res,
    auth,
    sessions,
    guard,
    audit,
    limiter,
    sessionId,
    context,
  };
}

describe("local password sign-in", () => {
  it("issues an audited full session for an active unenrolled admin", async () => {
    const f = fixture(true);
    await expect(f.auth.login(input, ip, f.res)).resolves.toEqual({ status: "ok" });
    expect(f.limiter.assertAllowed).toHaveBeenCalledWith(input.email, ip);
    expect(f.audit.write).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ADMIN_LOGIN_SUCCEEDED",
        metadata: { method: "local_password_only" },
      }),
    );
    await expect(f.sessions.readSession(f.sessionId())).resolves.toMatchObject({
      setupOnly: false,
      localPasswordOnly: true,
    });
    await expect(f.guard.canActivate(f.context())).resolves.toBe(true);

    f.admin.totpConfirmed = true;
    await expect(f.guard.canActivate(f.context())).rejects.toMatchObject({ status: 401 });
  });

  it("rejects password-only sessions when the option is turned off", async () => {
    const f = fixture(true);
    await f.auth.login(input, ip, f.res);
    f.env.allowLocalPasswordLogin = false;
    await expect(f.sessions.readSession(f.sessionId())).resolves.toBeNull();
  });

  it("requires enrollment by default and does not authorize an enrollment session", async () => {
    const f = fixture(false);
    await expect(f.auth.login(input, ip, f.res)).resolves.toEqual({
      status: "totp_setup_required",
    });
    await expect(f.guard.canActivate(f.context())).rejects.toMatchObject({ status: 403 });
    expect(f.admins.updateMany).not.toHaveBeenCalled();
  });

  it("still challenges enrolled admins even in password-only mode", async () => {
    const f = fixture(true, true);
    await expect(f.auth.login(input, ip, f.res)).resolves.toMatchObject({
      status: "totp_required",
      challengeToken: expect.any(String),
    });
    expect(f.cookie).not.toHaveBeenCalled();
  });

  it("does not issue a session for an incorrect password or a disabled admin", async () => {
    const f = fixture(true);
    await expect(
      f.auth.login({ ...input, password: "incorrect" }, ip, f.res),
    ).rejects.toMatchObject({ status: 401 });
    f.admin.status = "DISABLED";
    await expect(f.auth.login(input, ip, f.res)).rejects.toMatchObject({ status: 403 });
    expect(f.cookie).not.toHaveBeenCalled();
  });

  it("fails closed if the admin is no longer active and unenrolled at write time", async () => {
    const f = fixture(true);
    f.admins.updateMany.mockResolvedValue({ count: 0 });
    await expect(f.auth.login(input, ip, f.res)).rejects.toMatchObject({ status: 409 });
    expect(f.cookie).not.toHaveBeenCalled();
  });
});
