import { Inject, Injectable, HttpException, HttpStatus } from "@nestjs/common";
import type Redis from "ioredis";
import { createHash } from "crypto";
import { REDIS } from "../core/redis/redis.constants";
import { EnvService } from "../core/config/env.service";

@Injectable()
export class LoginLimiterService {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly env: EnvService,
  ) {}

  private key(kind: string, value: string): string {
    const d = createHash("sha256").update(value.toLowerCase()).digest("hex");
    return `limit:admin-login:${kind}:${d}`;
  }

  async assertAllowed(email: string, ip: string): Promise<void> {
    const [e, i] = await Promise.all([
      this.redis.get(this.key("email", email)),
      this.redis.get(this.key("ip", ip)),
    ]);
    if (
      Number(e ?? 0) >= this.env.loginMaxPer15Min ||
      Number(i ?? 0) >= this.env.loginMaxPer15Min * 5
    ) {
      throw new HttpException(
        {
          code: "LOGIN_TEMPORARILY_BLOCKED",
          message: "Too many login attempts. Try again later.",
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  async recordFailure(email: string, ip: string): Promise<void> {
    await Promise.all([
      this.bump(this.key("email", email)),
      this.bump(this.key("ip", ip)),
    ]);
  }

  async clearEmail(email: string): Promise<void> {
    await this.redis.del(this.key("email", email));
  }

  private async bump(key: string): Promise<void> {
    const p = this.redis.multi();
    p.incr(key);
    p.expire(key, this.env.loginLockSeconds);
    await p.exec();
  }
}
