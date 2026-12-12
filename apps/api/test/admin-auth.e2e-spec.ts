import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { AdminRole, AdminStatus } from "@prisma/client";
import * as argon2 from "argon2";
import { generateSecret, generateSync } from "otplib";
import request from "supertest";
import { PrismaService } from "../src/core/prisma/prisma.service";
import { createTestApp } from "./test-app";

describe("Admin authentication", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminId: string;
  const fixtureIds: string[] = [];
  const runId = randomUUID();
  const email = `auth-${runId}@shopbns.test`;
  const enrollmentEmail = `enroll-${runId}@shopbns.test`;
  const password = "Strong-Test-Password-123";
  const secret = generateSecret();

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    const owner = {
      name: "Auth Test",
      role: AdminRole.OWNER,
      status: AdminStatus.ACTIVE,
      passwordHash: await argon2.hash(password),
    };
    const confirmed = await prisma.adminUser.create({
      data: { ...owner, email, totpSecret: secret, totpConfirmed: true },
    });
    adminId = confirmed.id;
    fixtureIds.push(adminId);
    const unconfirmed = await prisma.adminUser.create({
      data: { ...owner, email: enrollmentEmail },
    });
    fixtureIds.push(unconfirmed.id);
  });

  afterAll(async () => {
    try {
      if (fixtureIds.length > 0) {
        await prisma.$transaction([
          prisma.auditLog.deleteMany({ where: { actorId: { in: fixtureIds } } }),
          prisma.adminUser.deleteMany({ where: { id: { in: fixtureIds } } }),
        ]);
      }
    } finally {
      await app?.close();
    }
  });

  it("rejects unknown fields in the request body", async () => {
    const res = await request(app.getHttpServer())
      .post("/v1/admin/auth/login")
      .send({ email, password, role: "OWNER" })
      .expect(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });

  it("gives a generic message for a wrong password", async () => {
    const res = await request(app.getHttpServer())
      .post("/v1/admin/auth/login")
      .send({ email, password: "not-the-password" })
      .expect(401);
    expect(res.body.code).toBe("INVALID_CREDENTIALS");
    expect(res.body.message).toBe("Email or password is incorrect.");
  });

  it("gives the same message for an unknown email", async () => {
    const res = await request(app.getHttpServer())
      .post("/v1/admin/auth/login")
      .send({ email: `unknown-${runId}@shopbns.test`, password: "wrong" })
      .expect(401);
    expect(res.body.message).toBe("Email or password is incorrect.");
  });

  it("forces TOTP enrolment on first login and then grants full access", async () => {
    const agent = request.agent(app.getHttpServer());
    const login = await agent
      .post("/v1/admin/auth/login")
      .send({ email: enrollmentEmail, password });
    expect(login.body.status).toBe("totp_setup_required");

    await agent.get("/v1/admin/dashboard").expect(403);

    const setup = await agent.post("/v1/admin/auth/totp/setup");
    expect(setup.body.secret).toBeTruthy();
    expect(setup.body.otpauthUrl).toContain("otpauth://totp/");

    await agent
      .post("/v1/admin/auth/totp/confirm")
      .send({ code: generateSync({ secret: setup.body.secret }) })
      .expect(201);

    const me = await agent.get("/v1/admin/auth/me").expect(200);
    expect(me.body.email).toBe(enrollmentEmail);
    expect(me.body.totpConfirmed).toBe(true);
    expect(me.body.passwordHash).toBeUndefined();
    expect(me.body.totpSecret).toBeUndefined();

    await agent.get("/v1/admin/dashboard").expect(200);
    await agent.post("/v1/admin/auth/logout").expect(201);
    await agent.get("/v1/admin/auth/me").expect(401);
  });

  it("requires password plus TOTP on later logins", async () => {
    const agent = request.agent(app.getHttpServer());
    const login = await agent.post("/v1/admin/auth/login").send({ email, password });
    expect(login.body.status).toBe("totp_required");
    expect(login.body.challengeToken).toBeTruthy();

    const epoch = Math.floor(Date.now() / 1000);
    const nearbyCodes = [-60, -30, 0, 30, 60].map((offset) =>
      generateSync({ secret, epoch: epoch + offset }),
    );
    const wrongCode = ["000000", "000001", "000002", "000003", "000004", "000005"].find(
      (value) => !nearbyCodes.includes(value),
    );
    await agent
      .post("/v1/admin/auth/verify-2fa")
      .send({ challengeToken: login.body.challengeToken, code: wrongCode })
      .expect(401);

    const second = await agent.post("/v1/admin/auth/login").send({ email, password });
    await agent
      .post("/v1/admin/auth/verify-2fa")
      .send({
        challengeToken: second.body.challengeToken,
        code: generateSync({ secret }),
      })
      .expect(201);

    await agent.get("/v1/admin/dashboard").expect(200);
  });

  it("consumes a challenge token only once", async () => {
    const login = await request(app.getHttpServer())
      .post("/v1/admin/auth/login")
      .send({ email, password });
    const payload = {
      challengeToken: login.body.challengeToken,
      code: generateSync({ secret }),
    };
    await request(app.getHttpServer())
      .post("/v1/admin/auth/verify-2fa")
      .send(payload)
      .expect(201);
    await request(app.getHttpServer())
      .post("/v1/admin/auth/verify-2fa")
      .send(payload)
      .expect(401);
  });

  it("rejects an invalid session cookie", async () => {
    await request(app.getHttpServer())
      .get("/v1/admin/dashboard")
      .set("Cookie", `${process.env.SESSION_COOKIE_NAME}=completely-made-up-value`)
      .expect(401);
  });

  it("applies the login limit to one identity without blocking unrelated traffic", async () => {
    const limitedEmail = `limited-${runId}@shopbns.test`;

    for (let i = 0; i < 5; i += 1) {
      await request(app.getHttpServer())
        .post("/v1/admin/auth/login")
        .send({ email: limitedEmail, password: "wrong" })
        .expect(401);
    }

    const blocked = await request(app.getHttpServer())
      .post("/v1/admin/auth/login")
      .send({ email: limitedEmail, password: "wrong" })
      .expect(429);
    expect(blocked.body.code).toBe("LOGIN_TEMPORARILY_BLOCKED");

    await request(app.getHttpServer()).get("/v1/health").expect(200);
    await request(app.getHttpServer())
      .post("/v1/admin/auth/login")
      .send({ email, password: "wrong" })
      .expect(401);
  });

  it("writes an audit record for login success and failure", async () => {
    const failed = { action: "ADMIN_LOGIN_FAILED" };
    const succeeded = { action: "ADMIN_LOGIN_SUCCEEDED", actorId: adminId };
    const failures = await prisma.auditLog.count({ where: failed });
    const successes = await prisma.auditLog.count({ where: succeeded });
    const api = request(app.getHttpServer());
    await api.post("/v1/admin/auth/login").send({ email, password: "wrong" }).expect(401);
    const login = await api
      .post("/v1/admin/auth/login")
      .send({ email, password })
      .expect(201);
    await api
      .post("/v1/admin/auth/verify-2fa")
      .send({ challengeToken: login.body.challengeToken, code: generateSync({ secret }) })
      .expect(201);
    expect(await prisma.auditLog.count({ where: failed })).toBeGreaterThan(failures);
    expect(await prisma.auditLog.count({ where: succeeded })).toBe(successes + 1);
  });

  it("handles ten simultaneous logins with separate sessions", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, async () => {
        const agent = request.agent(app.getHttpServer());
        const login = await agent
          .post("/v1/admin/auth/login")
          .send({ email, password })
          .expect(201);
        expect(login.body.status).toBe("totp_required");
        const verify = await agent
          .post("/v1/admin/auth/verify-2fa")
          .send({
            challengeToken: login.body.challengeToken,
            code: generateSync({ secret }),
          })
          .expect(201);
        const me = await agent.get("/v1/admin/auth/me").expect(200);
        expect(me.body.email).toBe(email);
        const cookie = (verify.headers["set-cookie"] as unknown as string[])?.find(
          (value) => value.startsWith(`${process.env.SESSION_COOKIE_NAME}=`),
        );
        expect(cookie).toBeDefined();
        return cookie?.split(";", 1)[0];
      }),
    );
    expect(new Set(results).size).toBe(10);
  });
});
