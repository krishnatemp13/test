import { EnvSchema } from "./env.schema";

const local = {
  DATABASE_URL: "postgresql://localhost:5433/shopbns?schema=public",
  REDIS_URL: "redis://127.0.0.1:6379",
  SESSION_SECRET: "test-secret-not-for-deployment-123456",
};

describe("local password sign-in environment", () => {
  it("is off by default", () => {
    expect(EnvSchema.parse(local).DEV_PASSWORD_ONLY_LOGIN).toBe(false);
  });

  it("accepts an explicit opt-in with local dependencies in development", () => {
    expect(
      EnvSchema.parse({ ...local, DEV_PASSWORD_ONLY_LOGIN: "true" })
        .DEV_PASSWORD_ONLY_LOGIN,
    ).toBe(true);
  });

  it.each(["production", "test"])("rejects opt-in in %s", (NODE_ENV) => {
    const result = EnvSchema.safeParse({
      ...local,
      DEV_PASSWORD_ONLY_LOGIN: "true",
      NODE_ENV,
    });
    expect(result.error?.issues).toContainEqual(
      expect.objectContaining({ path: ["DEV_PASSWORD_ONLY_LOGIN"] }),
    );
  });

  it.each([
    ["DATABASE_URL", "postgresql://shared.invalid:5432/shopbns"],
    ["DATABASE_URL", "postgresql://localhost:5432/shopbns?host=shared.invalid"],
    ["REDIS_URL", "redis://shared.invalid:6379"],
    ["REDIS_URL", "redis://localhost:6379?host=shared.invalid"],
    ["CORS_ORIGINS", "http://localhost:5173,https://erp.invalid"],
  ])("rejects a nonlocal or overridden %s", (key, value) => {
    const result = EnvSchema.safeParse({
      ...local,
      DEV_PASSWORD_ONLY_LOGIN: "true",
      [key]: value,
    });
    expect(result.error?.issues).toContainEqual(expect.objectContaining({ path: [key] }));
  });
});
