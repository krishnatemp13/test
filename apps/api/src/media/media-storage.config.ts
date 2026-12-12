import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { URL } from "node:url";
import { z } from "zod";
import type { EnvService } from "../core/config/env.service";

const httpUrl = z
  .string()
  .trim()
  .url()
  .superRefine((value, ctx) => {
    const url = URL.canParse(value) ? new URL(value) : null;
    if (
      !url ||
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Expected an HTTP(S) URL without credentials, query, or fragment.",
      });
    }
  })
  .transform((value) => new URL(value).toString().replace(/\/+$/, ""));

const mediaEnv = z
  .object({
    MEDIA_STORAGE_DRIVER: z.enum(["filesystem", "s3"]).default("filesystem"),
    MEDIA_STORAGE_DIR: z
      .string()
      .trim()
      .refine(isAbsolute, "Expected an absolute path.")
      .optional(),
    MEDIA_PUBLIC_BASE_URL: httpUrl.optional(),
    MEDIA_S3_BUCKET: z.string().trim().min(1).optional(),
    MEDIA_S3_REGION: z.string().trim().min(1).default("us-east-1"),
    MEDIA_S3_ENDPOINT: httpUrl.optional(),
    MEDIA_S3_FORCE_PATH_STYLE: z.enum(["true", "false"]).default("false"),
  })
  .strict();

export type MediaStorageConfig =
  | { driver: "filesystem"; root: string; publicBaseUrl: string }
  | {
      driver: "s3";
      publicBaseUrl: string;
      bucket: string;
      region: string;
      endpoint?: string;
      forcePathStyle: boolean;
    };

export function parseMediaStorageConfig(
  env: NodeJS.ProcessEnv,
  app: Pick<EnvService, "nodeEnv" | "port">,
): MediaStorageConfig {
  const production = app.nodeEnv === "production";
  const config = mediaEnv.parse({
    MEDIA_STORAGE_DRIVER: env.MEDIA_STORAGE_DRIVER,
    MEDIA_STORAGE_DIR: env.MEDIA_STORAGE_DIR,
    MEDIA_PUBLIC_BASE_URL: env.MEDIA_PUBLIC_BASE_URL,
    MEDIA_S3_BUCKET: env.MEDIA_S3_BUCKET,
    MEDIA_S3_REGION: env.MEDIA_S3_REGION ?? env.AWS_REGION ?? env.AWS_DEFAULT_REGION,
    MEDIA_S3_ENDPOINT: env.MEDIA_S3_ENDPOINT,
    MEDIA_S3_FORCE_PATH_STYLE: env.MEDIA_S3_FORCE_PATH_STYLE,
  });
  if (config.MEDIA_STORAGE_DRIVER === "filesystem") {
    if (production) throw new Error("Production requires MEDIA_STORAGE_DRIVER=s3.");
    return {
      driver: "filesystem",
      root: config.MEDIA_STORAGE_DIR ?? join(homedir(), ".shopwithbns", "storage"),
      publicBaseUrl: config.MEDIA_PUBLIC_BASE_URL ?? `http://localhost:${app.port}`,
    };
  }
  const publicBaseUrl = config.MEDIA_PUBLIC_BASE_URL;
  const bucket = config.MEDIA_S3_BUCKET;
  const endpoint = config.MEDIA_S3_ENDPOINT;
  if (!publicBaseUrl || !bucket) {
    throw new Error(
      "S3 media storage requires MEDIA_PUBLIC_BASE_URL and MEDIA_S3_BUCKET.",
    );
  }
  if (
    production &&
    (!publicBaseUrl.startsWith("https://") ||
      (endpoint && !endpoint.startsWith("https://")))
  ) {
    throw new Error("Production media storage requires HTTPS URLs.");
  }
  return {
    driver: "s3",
    publicBaseUrl,
    bucket,
    region: config.MEDIA_S3_REGION,
    endpoint,
    forcePathStyle: config.MEDIA_S3_FORCE_PATH_STYLE === "true",
  };
}
