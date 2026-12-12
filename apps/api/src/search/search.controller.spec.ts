import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import request from "supertest";
import { AdminSessionGuard } from "../auth/admin-session.guard";
import { FullAdminSessionGuard } from "../auth/full-admin-session.guard";
import { SessionService } from "../auth/session.service";
import { EnvService } from "../core/config/env.service";
import { PrismaService } from "../core/prisma/prisma.service";
import { SearchController } from "./search.controller";
import { SearchService } from "./search.service";

let app: INestApplication;
const status = jest.fn(() => ({ health: "DISABLED" }));
const reindex = jest.fn(() => ({ phase: "QUEUED" }));
const testQuery = jest.fn(() => ({ hits: [] }));
const prefix = "/v1/admin/search";
const adminCookie = "search_admin_spec=full-admin";

beforeAll(async () => {
  const module = await Test.createTestingModule({
    controllers: [SearchController],
    providers: [
      AdminSessionGuard,
      FullAdminSessionGuard,
      { provide: EnvService, useValue: { sessionCookieName: "search_admin_spec" } },
      {
        provide: PrismaService,
        useValue: { adminUser: { findUnique: () => ({ status: "ACTIVE" }) } },
      },
      {
        provide: SessionService,
        useValue: {
          readSession: (id: string) =>
            ["full-admin", "setup-admin"].includes(id)
              ? { adminId: "a1", setupOnly: id === "setup-admin" }
              : null,
        },
      },
      {
        provide: SearchService,
        useValue: { status, requestReindex: reindex, testQuery },
      },
    ],
  }).compile();
  app = module.createNestApplication();
  app.setGlobalPrefix("v1");
  app.use(cookieParser());
  await app.init();
});
afterAll(async () => {
  await app?.close();
});

it("protects search routes from unauthenticated, customer and setup-only sessions", async () => {
  await request(app.getHttpServer()).get(`${prefix}/status`).expect(401);
  await request(app.getHttpServer())
    .post(`${prefix}/reindex`)
    .set("Cookie", "customer_session=customer")
    .send({})
    .expect(401);
  await request(app.getHttpServer())
    .get(`${prefix}/failures`)
    .set("Cookie", "search_admin_spec=setup-admin")
    .expect(403);
  await request(app.getHttpServer()).get(`${prefix}/synonyms`).expect(401);
  await request(app.getHttpServer())
    .put(`${prefix}/synonyms`)
    .send({ version: 0, groups: [] })
    .expect(401);
  await request(app.getHttpServer())
    .post(`${prefix}/test-query`)
    .send({ query: "ladoo" })
    .expect(401);
  expect(status).not.toHaveBeenCalled();
  expect(testQuery).not.toHaveBeenCalled();
  expect(reindex).not.toHaveBeenCalled();
});

it("validates requests and accepts a full administrator session", async () => {
  await request(app.getHttpServer())
    .get(`${prefix}/status`)
    .set("Cookie", adminCookie)
    .expect(200);
  await request(app.getHttpServer())
    .post(`${prefix}/reindex`)
    .set("Cookie", adminCookie)
    .send({ index: "other" })
    .expect(400);
  await request(app.getHttpServer())
    .post(`${prefix}/reindex`)
    .set("Cookie", adminCookie)
    .send({})
    .expect(202);
  expect(reindex).toHaveBeenCalledWith("a1");
  await request(app.getHttpServer())
    .post(`${prefix}/test-query`)
    .set("Cookie", adminCookie)
    .send({ query: " ladoo " })
    .expect(200);
  expect(testQuery).toHaveBeenCalledWith({ query: "ladoo" });
});
