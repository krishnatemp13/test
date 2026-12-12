import { randomUUID } from "node:crypto";
import { getTestTargets } from "../../../scripts/test-targets.cjs";

// Refuse to start before Prisma or Redis clients are created. Never load dev .env files.
const { databaseUrl, redisUrl } = getTestTargets();
Object.assign(process.env, {
  NODE_ENV: "test",
  DEV_PASSWORD_ONLY_LOGIN: "false",
  LOG_LEVEL: "error",
  PORT: "4099",
  DATABASE_URL: databaseUrl,
  REDIS_URL: redisUrl,
  CORS_ORIGINS: "http://localhost:5173,http://localhost:3000",
  SESSION_SECRET: randomUUID(),
  SESSION_COOKIE_NAME: "bns_test_sid",
  SESSION_TTL_SECONDS: "300",
  CHALLENGE_TTL_SECONDS: "60",
  COOKIE_SECURE: "false",
  COOKIE_SAMESITE: "lax",
  TOTP_ISSUER: "ShopWithBNS Test",
  ADMIN_LOGIN_MAX_PER_15MIN: "5",
  ADMIN_LOGIN_LOCK_SECONDS: "60",
});
