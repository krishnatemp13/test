import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { ZodError } from "zod";
import type { Request, Response } from "express";
import { EnvService } from "../config/env.service";

const CODE_FOR: Record<number, string> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  422: "UNPROCESSABLE_ENTITY",
  429: "TOO_MANY_REQUESTS",
  500: "INTERNAL_ERROR",
  503: "SERVICE_UNAVAILABLE",
};

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger("Exception");
  constructor(private readonly env: EnvService) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const requestId = (req as any).id as string | undefined;

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = "INTERNAL_ERROR";
    let message = "Something went wrong.";
    let field: string | undefined;
    let details: Record<string, unknown> | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === "string") {
        message = body;
        code = CODE_FOR[status] ?? `HTTP_${status}`;
      } else if (body && typeof body === "object") {
        const b = body as Record<string, unknown>;
        code =
          typeof b.code === "string" ? b.code : (CODE_FOR[status] ?? `HTTP_${status}`);
        const m = b.message;
        message = Array.isArray(m) ? m.join(", ") : typeof m === "string" ? m : message;
        field = typeof b.field === "string" ? b.field : undefined;
        details =
          b.details && typeof b.details === "object"
            ? (b.details as Record<string, unknown>)
            : undefined;
      }
    } else if (exception instanceof ZodError) {
      status = HttpStatus.BAD_REQUEST;
      code = "VALIDATION_ERROR";
      message = "The request contains invalid data.";
      field = exception.issues[0]?.path.join(".");
      details = {
        issues: exception.issues.map((i) => ({
          field: i.path.join("."),
          message: i.message,
        })),
      };
    } else {
      this.logger.error(
        {
          requestId,
          method: req.method,
          path: req.originalUrl,
          exception:
            exception instanceof Error
              ? {
                  name: exception.name,
                  message: exception.message,
                  stack: this.env.isProd ? undefined : exception.stack,
                }
              : exception,
        },
        "Unhandled request error",
      );
    }

    res.status(status).json({
      code,
      message,
      ...(field ? { field } : {}),
      ...(details ? { details } : {}),
      ...(requestId ? { requestId } : {}),
    });
  }
}
