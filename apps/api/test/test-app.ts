import { randomUUID } from "node:crypto";
import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import Redis from "ioredis";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/core/bootstrap/configure-app";
import { EnvService } from "../src/core/config/env.service";
import { REDIS } from "../src/core/redis/redis.constants";

export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(REDIS)
    .useFactory({
      inject: [EnvService],
      factory: (env: EnvService) =>
        new Redis(env.redisUrl, {
          keyPrefix: `shopbns:test:${randomUUID()}:`,
          connectTimeout: 3000,
          maxRetriesPerRequest: 1,
          retryStrategy: () => null,
        }),
    })
    .compile();
  const app = moduleRef.createNestApplication();
  try {
    await configureApp(app);
    await app.init();
    return app;
  } catch (error) {
    await app.close().catch(() => undefined);
    throw error;
  }
}
