import { z } from "zod";

export const MEDIA_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
export const MEDIA_DERIVATIVE_WIDTHS = [1200, 800, 400] as const;

export const MediaUploadBody = z
  .object({
    alt: z
      .string()
      .trim()
      .min(1)
      .max(250)
      .refine((s) => !s.includes("\0")),
  })
  .strict();
export type MediaUploadBody = z.infer<typeof MediaUploadBody>;

export const MediaListQuery = z
  .object({
    q: z
      .string()
      .trim()
      .max(120)
      .refine((s) => !s.includes("\0"))
      .optional(),
    limit: z
      .string()
      .regex(/^[1-9]\d{0,2}$/)
      .transform(Number)
      .pipe(z.number().int().max(100))
      .default("24"),
    cursor: z.string().cuid().max(64).optional(),
  })
  .strict();
export type MediaListQuery = z.infer<typeof MediaListQuery>;

const imageMetadata = z.object({
  url: z.string().url(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  bytes: z.number().int().positive(),
});

export const MediaDerivativeDto = imageMetadata
  .extend({
    targetWidth: z
      .number()
      .refine((n) => MEDIA_DERIVATIVE_WIDTHS.some((width) => width === n)),
  })
  .strict();
export type MediaDerivativeDto = z.infer<typeof MediaDerivativeDto>;

export const MediaUploadResponse = imageMetadata
  .extend({
    id: z.string().cuid(),
    alt: z.string(),
    derivatives: z.array(MediaDerivativeDto),
  })
  .strict();
export type MediaUploadResponse = z.infer<typeof MediaUploadResponse>;

export const MediaListResponse = z
  .object({
    items: z.array(MediaUploadResponse),
    nextCursor: z.string().cuid().nullable(),
  })
  .strict();
export type MediaListResponse = z.infer<typeof MediaListResponse>;
