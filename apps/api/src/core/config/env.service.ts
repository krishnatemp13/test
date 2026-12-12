import { Injectable } from "@nestjs/common";
import { EnvSchema, Env } from "./env.schema";

@Injectable()
export class EnvService {
  private readonly env: Env;
  constructor() {
    const parsed = EnvSchema.safeParse(process.env);
    if (!parsed.success) {
      const issues = parsed.error.issues
        .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
        .join("\n");
      throw new Error(`Invalid environment configuration:\n${issues}`);
    }
    this.env = parsed.data;
  }
  get nodeEnv() {
    return this.env.NODE_ENV;
  }
  get isProd() {
    return this.env.NODE_ENV === "production";
  }
  get isTest() {
    return this.env.NODE_ENV === "test";
  }
  get allowLocalPasswordLogin() {
    return this.env.DEV_PASSWORD_ONLY_LOGIN;
  }
  get bindHost() {
    return this.allowLocalPasswordLogin ? "127.0.0.1" : "0.0.0.0";
  }
  get port() {
    return this.env.PORT;
  }
  get logLevel() {
    return this.env.LOG_LEVEL;
  }
  get databaseUrl() {
    return this.env.DATABASE_URL;
  }
  get redisUrl() {
    return this.env.REDIS_URL;
  }
  get corsOrigins() {
    return this.env.CORS_ORIGINS.split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  get sessionSecret() {
    return this.env.SESSION_SECRET;
  }
  get sessionCookieName() {
    return this.env.SESSION_COOKIE_NAME;
  }
  get sessionTtlSeconds() {
    return this.env.SESSION_TTL_SECONDS;
  }
  get challengeTtlSeconds() {
    return this.env.CHALLENGE_TTL_SECONDS;
  }
  get cookieSecure() {
    return this.env.COOKIE_SECURE;
  }
  get cookieSameSite(): "lax" | "strict" | "none" {
    return this.env.COOKIE_SAMESITE;
  }
  get totpIssuer() {
    return this.env.TOTP_ISSUER;
  }
  get loginMaxPer15Min() {
    return this.env.ADMIN_LOGIN_MAX_PER_15MIN;
  }
  get loginLockSeconds() {
    return this.env.ADMIN_LOGIN_LOCK_SECONDS;
  }
}
