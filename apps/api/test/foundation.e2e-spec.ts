import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { createTestApp } from "./test-app";

describe("Phase 1 foundation", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app?.close();
  });

  it("serves health with a request id", async () => {
    const res = await request(app.getHttpServer()).get("/v1/health").expect(200);
    expect(res.body.status).toBe("ok");
    expect(res.headers["x-request-id"]).toBeTruthy();
  });

  it("preserves a supplied request id", async () => {
    const res = await request(app.getHttpServer())
      .get("/v1/health")
      .set("x-request-id", "trace-abc-123")
      .expect(200);
    expect(res.headers["x-request-id"]).toBe("trace-abc-123");
  });

  it("reports postgres and redis ready", async () => {
    const res = await request(app.getHttpServer()).get("/v1/ready").expect(200);
    expect(res.body).toEqual({
      status: "ready",
      checks: { postgres: "up", redis: "up" },
    });
  });

  it("returns a uniform error envelope with no stack trace", async () => {
    const res = await request(app.getHttpServer()).get("/v1/does-not-exist").expect(404);
    expect(res.body.code).toBe("NOT_FOUND");
    expect(res.body.requestId).toBeTruthy();
    expect(res.body.stack).toBeUndefined();
  });

  it("sets security headers", async () => {
    const res = await request(app.getHttpServer()).get("/v1/health").expect(200);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBeDefined();
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("allows the ERP origin through CORS", async () => {
    const res = await request(app.getHttpServer())
      .options("/v1/health")
      .set("Origin", "http://localhost:5173")
      .set("Access-Control-Request-Method", "GET");
    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
  });

  it("does not globally throttle concurrent public traffic", async () => {
    const results = await Promise.all(
      Array.from({ length: 200 }, () => request(app.getHttpServer()).get("/v1/health")),
    );
    expect(results.every((r) => r.status === 200)).toBe(true);
  });

  it("requires a session for protected admin routes", async () => {
    const res = await request(app.getHttpServer()).get("/v1/admin/dashboard").expect(401);
    expect(res.body.code).toBe("ADMIN_SESSION_REQUIRED");
  });
});
