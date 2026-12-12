import { Module } from "@nestjs/common";
import { LoggerModule as PinoLoggerModule } from "nestjs-pino";
import { EnvService } from "../config/env.service";
import { ConfigModule } from "../config/config.module";

@Module({
  imports: [
    PinoLoggerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [EnvService],
      useFactory: (env: EnvService) => ({
        pinoHttp: {
          level: env.logLevel,
          transport: env.isProd
            ? undefined
            : { target: "pino-pretty", options: { singleLine: true, colorize: true } },
          redact: {
            paths: [
              "req.headers.cookie",
              "req.headers.authorization",
              "req.body.password",
              "req.body.code",
              "req.body.challengeToken",
              "res.headers['set-cookie']",
            ],
            censor: "[redacted]",
          },
          customProps: (req: any) => ({ requestId: req.id }),
          serializers: {
            req: (req: any) => ({ id: req.id, method: req.method, url: req.url }),
            res: (res: any) => ({ statusCode: res.statusCode }),
          },
          autoLogging: {
            ignore: (req: any) => req.url === "/v1/health" || req.url === "/v1/ready",
          },
        },
      }),
    }),
  ],
})
export class LoggerModule {}
