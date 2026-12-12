import { Global, Inject, Module, OnApplicationShutdown } from "@nestjs/common";
import Redis from "ioredis";
import { EnvService } from "../config/env.service";
import { REDIS } from "./redis.constants";

class RedisShutdown implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}
  async onApplicationShutdown() {
    await this.redis.quit();
  }
}

@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      inject: [EnvService],
      useFactory: (env: EnvService) =>
        new Redis(env.redisUrl, {
          maxRetriesPerRequest: 2,
          enableReadyCheck: true,
          lazyConnect: false,
          retryStrategy: (n) => Math.min(n * 100, 2000),
        }),
    },
    RedisShutdown,
  ],
  exports: [REDIS],
})
export class RedisModule {}
