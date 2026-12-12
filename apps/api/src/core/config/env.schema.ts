import { z } from "zod";

const boolString = z
  .enum(["true", "false"])
  .default("false")
  .transform((v) => v === "true");

const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
const databaseOptions = [
  "schema",
  "sslmode",
  "connect_timeout",
  "connection_limit",
  "pool_timeout",
];

function localUrl(value: string, protocols: readonly string[]): URL | undefined {
  try {
    const url = new URL(value);
    if (
      protocols.includes(url.protocol) &&
      loopbackHosts.has(url.hostname) &&
      !url.hash
    ) {
      return url;
    }
  } catch {
    return undefined;
  }
}

export const EnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace"])
      .default("info"),
    DATABASE_URL: z.string().min(1),
    REDIS_URL: z.string().min(1),
    CORS_ORIGINS: z.string().default("http://localhost:5173,http://localhost:3000"),
    SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
    SESSION_COOKIE_NAME: z.string().default("bns_adm_sid"),
    SESSION_TTL_SECONDS: z.coerce.number().int().min(60).default(43200),
    CHALLENGE_TTL_SECONDS: z.coerce.number().int().min(30).max(900).default(300),
    COOKIE_SECURE: boolString,
    COOKIE_SAMESITE: z.enum(["lax", "strict", "none"]).default("lax"),
    TOTP_ISSUER: z.string().default("ShopWithBNS"),
    ADMIN_LOGIN_MAX_PER_15MIN: z.coerce.number().int().min(1).max(100).default(5),
    ADMIN_LOGIN_LOCK_SECONDS: z.coerce.number().int().min(60).default(900),
    DEV_PASSWORD_ONLY_LOGIN: boolString,
  })
  .superRefine((env, ctx) => {
    if (!env.DEV_PASSWORD_ONLY_LOGIN) return;
    if (env.NODE_ENV !== "development") {
      ctx.addIssue({
        code: "custom",
        path: ["DEV_PASSWORD_ONLY_LOGIN"],
        message: "Allowed only in development",
      });
      return;
    }
    const db = localUrl(env.DATABASE_URL, ["postgres:", "postgresql:"]);
    if (
      !db ||
      [...db.searchParams.keys()].some((option) => !databaseOptions.includes(option))
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["DATABASE_URL"],
        message:
          "Local password sign-in requires a loopback PostgreSQL URL without routing overrides",
      });
    }
    const redis = localUrl(env.REDIS_URL, ["redis:", "rediss:"]);
    if (!redis || redis.search) {
      ctx.addIssue({
        code: "custom",
        path: ["REDIS_URL"],
        message:
          "Local password sign-in requires a loopback Redis URL without query overrides",
      });
    }
    const origins = env.CORS_ORIGINS.split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    if (
      origins.some((origin) => localUrl(origin, ["http:", "https:"])?.origin !== origin)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["CORS_ORIGINS"],
        message: "Local password sign-in requires loopback browser origins",
      });
    }
  });

export type Env = z.infer<typeof EnvSchema>;
