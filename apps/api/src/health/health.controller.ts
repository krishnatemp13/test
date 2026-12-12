import { Controller, Get, HttpException, HttpStatus, Inject } from "@nestjs/common";
import { PrismaService } from "../core/prisma/prisma.service";
import { REDIS } from "../core/redis/redis.constants";
import type Redis from "ioredis";
import { EnvService } from "../core/config/env.service";

@Controller()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly env: EnvService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  @Get("health")
  health() {
    return {
      status: "ok",
      service: "shopbns-api",
      environment: this.env.nodeEnv,
      timestamp: new Date().toISOString(),
    };
  }

  @Get("ready")
  async ready() {
    const checks: Record<string, "up" | "down"> = { postgres: "down", redis: "down" };
    await Promise.allSettled([
      this.prisma.$queryRaw`SELECT 1`.then(() => {
        checks.postgres = "up";
      }),
      this.redis.ping().then(() => {
        checks.redis = "up";
      }),
    ]);
    const ready = Object.values(checks).every((s) => s === "up");
    if (!ready) {
      throw new HttpException(
        {
          code: "NOT_READY",
          message: "One or more required services are unavailable.",
          details: { checks },
        },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return { status: "ready", checks };
  }
}
