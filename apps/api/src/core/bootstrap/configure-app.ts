import type { INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import { Logger } from "nestjs-pino";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { randomUUID } from "crypto";
import { EnvService } from "../config/env.service";
import { HttpExceptionFilter } from "../errors/http-exception.filter";

export async function configureApp(app: INestApplication): Promise<INestApplication> {
  const expressApp = app as NestExpressApplication;
  const env = app.get(EnvService);

  app.useLogger(app.get(Logger));

  expressApp.use((req: any, res: any, next: () => void) => {
    const supplied = req.headers["x-request-id"];
    req.id =
      typeof supplied === "string" && supplied.length > 0 && supplied.length <= 128
        ? supplied
        : randomUUID();
    res.setHeader("x-request-id", req.id);
    next();
  });

  expressApp.use(
    helmet({
      crossOriginResourcePolicy: { policy: "same-site" },
      contentSecurityPolicy: env.isProd ? undefined : false,
    }),
  );
  expressApp.use(cookieParser(env.sessionSecret));
  expressApp.use(
    "/v1/admin",
    (_req: unknown, res: import("express").Response, next: () => void) => {
      res.setHeader("Cache-Control", "private, no-store");
      next();
    },
  );

  app.enableCors({
    origin: (
      origin: string | undefined,
      cb: (error: Error | null, allow: boolean) => void,
    ) => {
      if (!origin) return cb(null, true);
      if (env.corsOrigins.includes(origin)) return cb(null, true);
      return cb(new Error("CORS blocked"), false);
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id", "Idempotency-Key"],
    maxAge: 600,
  });

  app.setGlobalPrefix("v1");
  app.useGlobalFilters(new HttpExceptionFilter(env));
  app.enableShutdownHooks();

  if (!env.isProd) {
    const doc = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle("ShopWithBNS API").setVersion("1.0").build(),
    );
    SwaggerModule.setup("docs", app, doc);
  }

  return app;
}
