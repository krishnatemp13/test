import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import request from "supertest";
import { AdminSessionGuard } from "../auth/admin-session.guard";
import { FullAdminSessionGuard } from "../auth/full-admin-session.guard";
import { SessionService } from "../auth/session.service";
import { EnvService } from "../core/config/env.service";
import { HttpExceptionFilter } from "../core/errors/http-exception.filter";
import { PrismaService } from "../core/prisma/prisma.service";
import { InventoryController } from "./inventory.controller";
import { InventoryService } from "./inventory.service";

jest.mock("../search/search-outbox", () => ({ markSearchProducts: jest.fn() }));

describe("inventory admin HTTP API (without database or Redis)", () => {
  let app: INestApplication;
  const env = { sessionCookieName: "test_admin_session", isProd: false };
  const service = {
    list: jest.fn(),
    adjust: jest.fn(),
    previewCsv: jest.fn(),
    applyCsv: jest.fn(),
  };
  const session = (setupOnly: boolean) => ({ adminId: "staff-admin", setupOnly });
  const headers = { Cookie: "test_admin_session=full" };
  beforeAll(async () => {
    const fixture = await Test.createTestingModule({
      controllers: [InventoryController],
      providers: [
        FullAdminSessionGuard,
        AdminSessionGuard,
        { provide: EnvService, useValue: env },
        { provide: InventoryService, useValue: service },
        {
          provide: SessionService,
          useValue: {
            readSession: (id: string) =>
              id === "full" ? session(false) : id === "setup" ? session(true) : null,
          },
        },
        {
          provide: PrismaService,
          useValue: { adminUser: { findUnique: async () => ({ status: "ACTIVE" }) } },
        },
      ],
    }).compile();
    app = fixture.createNestApplication();
    app.use(cookieParser());
    app.useGlobalFilters(new HttpExceptionFilter(env as EnvService));
    app.setGlobalPrefix("v1");
    await app.init();
  });
  afterAll(async () => app?.close());
  beforeEach(() => jest.clearAllMocks());

  it("requires a full admin session, not a pending TOTP setup session", async () => {
    await request(app.getHttpServer()).get("/v1/admin/inventory").expect(401);
    await request(app.getHttpServer())
      .get("/v1/admin/inventory")
      .set("Cookie", "test_admin_session=setup")
      .expect(403);
    expect(service.list).not.toHaveBeenCalled();
  });

  it("enforces strict query pagination and private caching on the guarded list", async () => {
    service.list.mockResolvedValue({ items: [], nextCursor: null });
    await request(app.getHttpServer())
      .get("/v1/admin/inventory?pageSize=101")
      .set(headers)
      .expect(400);
    await request(app.getHttpServer())
      .get("/v1/admin/inventory?status=LOW_STOCK&pageSize=2&q=bell")
      .set(headers)
      .expect(200)
      .expect("Cache-Control", "private, no-store")
      .expect({ items: [], nextCursor: null });
    expect(service.list).toHaveBeenCalledTimes(1);
    expect(service.list).toHaveBeenCalledWith({
      pageSize: "2",
      status: "LOW_STOCK",
      q: "bell",
    });
  });

  it("rejects reasonless, fractional and actor-injecting adjustments, taking the actor only from the session", async () => {
    const endpoint = "/v1/admin/inventory/variant-1/adjustments";
    service.adjust.mockResolvedValue({ item: {}, movement: {} });
    for (const body of [
      { delta: 1 },
      { delta: 1.5, reason: "RECEIVED" },
      { delta: 1, reason: "RECEIVED", adminId: "spoof" },
    ]) {
      await request(app.getHttpServer())
        .post(endpoint)
        .set(headers)
        .send(body)
        .expect(400);
    }
    await request(app.getHttpServer())
      .post(endpoint)
      .set(headers)
      .send({ delta: -1, reason: "DAMAGED", expectedVersion: 5 })
      .expect(201);
    expect(service.adjust).toHaveBeenCalledTimes(1);
    expect(service.adjust).toHaveBeenCalledWith(
      "variant-1",
      { delta: -1, reason: "DAMAGED", expectedVersion: 5 },
      "staff-admin",
    );
  });

  it("separates dry-run from apply and rejects an apply without preview proof", async () => {
    const csv = "sku,onHand\nSKU-1,7";
    service.previewCsv.mockResolvedValue({
      rows: [],
      errors: [],
      changedCount: 0,
      previewToken: null,
      expiresAt: null,
    });
    await request(app.getHttpServer())
      .post("/v1/admin/inventory/csv/preview")
      .set(headers)
      .send({ csv })
      .expect(200)
      .expect("Cache-Control", "private, no-store");
    await request(app.getHttpServer())
      .post("/v1/admin/inventory/csv/apply")
      .set(headers)
      .send({ csv })
      .expect(400);
    expect(service.previewCsv).toHaveBeenCalledWith({ csv }, "staff-admin");
    expect(service.applyCsv).not.toHaveBeenCalled();
  });
});
