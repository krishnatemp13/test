import { z } from "zod";

export const ORIGINAL_MEDIA_FILE = "original.webp";
export const MEDIA_IMAGE_MIME_TYPE = "image/webp";
export const MEDIA_IMAGE_CACHE_CONTROL = "public, max-age=31536000, immutable";

const riff = Buffer.from("RIFF");
const webp = Buffer.from("WEBP");

export function hasWebpSignature(data: Buffer): boolean {
  return data.subarray(0, 4).equals(riff) && data.subarray(8, 12).equals(webp);
}

export const MediaAssetId = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
export const PublicMediaParams = z
  .object({
    assetId: MediaAssetId,
    file: z.enum([ORIGINAL_MEDIA_FILE, "1200.webp", "800.webp", "400.webp"]),
  })
  .strict();
export type PublicMediaParams = z.infer<typeof PublicMediaParams>;
export type MediaFile = PublicMediaParams["file"];

export function mediaObjectKey(assetId: string, file: MediaFile) {
  return `media/${assetId}/${file}`;
}
