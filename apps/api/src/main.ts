import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module";
import { EnvService } from "./core/config/env.service";
import { configureApp } from "./core/bootstrap/configure-app";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  await configureApp(app);
  const env = app.get(EnvService);
  await app.listen(env.port, env.bindHost);
  app.get(Logger).log(`API listening on http://localhost:${env.port}/v1`);
}

bootstrap().catch((e) => {
  console.error("Bootstrap failed", e);
  process.exit(1);
});
