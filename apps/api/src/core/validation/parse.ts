import { BadRequestException } from "@nestjs/common";
import type { ZodType, ZodTypeDef } from "zod";

export function parseWith<T>(schema: ZodType<T, ZodTypeDef, unknown>, input: unknown): T {
  const r = schema.safeParse(input);
  if (!r.success) {
    throw new BadRequestException({
      code: "VALIDATION_ERROR",
      message: "The request contains invalid data.",
      details: {
        issues: r.error.issues.map((i) => ({
          field: i.path.join("."),
          message: i.message,
        })),
      },
    });
  }
  return r.data;
}
