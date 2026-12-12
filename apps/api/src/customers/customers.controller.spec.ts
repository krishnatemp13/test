import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import request from "supertest";
import { AdminSessionGuard } from "../auth/admin-session.guard";
import { FullAdminSessionGuard } from "../auth/full-admin-session.guard";
import { SessionService } from "../auth/session.service";
import { EnvService } from "../core/config/env.service";
import { PrismaService } from "../core/prisma/prisma.service";
import { CustomersController } from "./customers.controller";
import { CustomersService } from "./customers.service";
import { WholesaleController } from "./wholesale.controller";

const list = jest.fn().mockResolvedValue({ items: [], page: 1, limit: 25, total: 0 });
const changeBlock = jest.fn().mockResolvedValue({ status: "BLOCKED", version: 2 });
const cookies = {
  full: "admin_cookie=full",
  setup: "admin_cookie=setup",
  customer: "customer_cookie=full",
};

async function testApp() {
  const module = await Test.createTestingModule({
    controllers: [CustomersController, WholesaleController],
    providers: [
      AdminSessionGuard,
      FullAdminSessionGuard,
      { provide: CustomersService, useValue: { list, changeBlock } },
      { provide: EnvService, useValue: { sessionCookieName: "admin_cookie" } },
      {
        provide: PrismaService,
        useValue: {
          adminUser: { findUnique: jest.fn().mockResolvedValue({ status: "ACTIVE" }) },
        },
      },
      {
        provide: SessionService,
        useValue: {
          readSession: jest.fn((id: string) =>
            id === "full" || id === "setup"
              ? { adminId: "admin_1", setupOnly: id === "setup" }
              : null,
          ),
        },
      },
    ],
  }).compile();
  const app = module.createNestApplication();
  app.use(cookieParser());
  app.setGlobalPrefix("v1");
  await app.init();
  return app;
}

describe("admin customer and wholesale route boundary", () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await testApp();
  });
  beforeEach(() => {
    jest.clearAllMocks();
  });
  afterAll(async () => {
    await app?.close();
  });

  it.each([
    "/v1/admin/customers",
    "/v1/admin/wholesale/applications",
    "/v1/admin/wholesale/missing-prices",
    "/v1/admin/wholesale/program",
  ])("%s requires a full admin session", async (path) => {
    await request(app.getHttpServer()).get(path).expect(401);
    await request(app.getHttpServer())
      .get(path)
      .set("Cookie", cookies.customer)
      .expect(401);
    await request(app.getHttpServer()).get(path).set("Cookie", cookies.setup).expect(403);
  });

  it("keeps authorized contact responses out of caches and accepts search terms in the body", async () => {
    await request(app.getHttpServer())
      .get("/v1/admin/customers")
      .set("Cookie", cookies.full)
      .expect(200)
      .expect("Cache-Control", "private, no-store");
    await request(app.getHttpServer())
      .post("/v1/admin/customers/search")
      .set("Cookie", cookies.full)
      .send({ q: " customer@example.test " })
      .expect(200);
    expect(list).toHaveBeenLastCalledWith({ q: "customer@example.test" });
    await request(app.getHttpServer())
      .get("/v1/admin/customers?limit=101")
      .set("Cookie", cookies.full)
      .expect(400);
  });

  it("takes the mutation actor from the admin session and refuses an injected actor or blank reason", async () => {
    const path = "/v1/admin/customers/customer_1/block";
    const input = { expectedVersion: 1, reason: " Confirm contact information " };
    await request(app.getHttpServer())
      .post(path)
      .set("Cookie", cookies.full)
      .send({ ...input, actorId: "fake_admin" })
      .expect(400);
    await request(app.getHttpServer())
      .post(path)
      .set("Cookie", cookies.full)
      .send({ ...input, reason: " " })
      .expect(400);
    expect(changeBlock).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .post(path)
      .set("Cookie", cookies.full)
      .send(input)
      .expect(200);
    expect(changeBlock).toHaveBeenCalledWith(
      "customer_1",
      { expectedVersion: 1, reason: "Confirm contact information" },
      true,
      "admin_1",
    );
  });
});
