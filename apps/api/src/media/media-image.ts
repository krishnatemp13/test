import { BadRequestException, PayloadTooLargeException } from "@nestjs/common";
import { MEDIA_DERIVATIVE_WIDTHS, MEDIA_UPLOAD_MAX_BYTES } from "@shopbns/types";
import sharp from "sharp";
import { ORIGINAL_MEDIA_FILE, hasWebpSignature } from "./media-objects";

const MAX_INPUT_PIXELS = 24_000_000;
const MAX_OUTPUT_EDGE = 2400;
type DerivativeWidth = (typeof MEDIA_DERIVATIVE_WIDTHS)[number];

interface EncodedImage {
  data: Buffer;
  width: number;
  height: number;
  bytes: number;
}

type OriginalImage = EncodedImage & { file: typeof ORIGINAL_MEDIA_FILE };
type DerivativeImage = EncodedImage & {
  file: `${DerivativeWidth}.webp`;
  targetWidth: DerivativeWidth;
};
export type MediaImage = OriginalImage | DerivativeImage;

const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function signature(buf: Buffer): "jpeg" | "png" | "webp" | undefined {
  if (buf.subarray(0, 8).equals(pngSignature)) return "png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  if (hasWebpSignature(buf)) return "webp";
}

function invalidImage() {
  return new BadRequestException({
    code: "INVALID_IMAGE",
    message:
      "Upload a valid, non-animated JPEG, PNG, or WebP image (up to 24 megapixels).",
  });
}

async function encode(
  source: sharp.Sharp,
  resize: sharp.ResizeOptions,
): Promise<EncodedImage> {
  // Sharp's default output omits EXIF, XMP, and other source metadata.
  const { data, info } = await source
    .clone()
    .rotate()
    .resize({ ...resize, withoutEnlargement: true })
    .webp({ quality: 85 })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, bytes: data.length };
}

export async function encodeMediaImage(input: Buffer): Promise<{
  original: OriginalImage;
  derivatives: DerivativeImage[];
}> {
  if (input.length > MEDIA_UPLOAD_MAX_BYTES) {
    throw new PayloadTooLargeException({
      code: "IMAGE_TOO_LARGE",
      message: "Images must be 5 MB or smaller.",
    });
  }
  const format = signature(input);
  if (!format) throw invalidImage();

  try {
    const source = sharp(input, {
      limitInputPixels: MAX_INPUT_PIXELS,
      failOn: "warning",
    });
    const metadata = await source.metadata();
    if (metadata.format !== format || (metadata.pages ?? 1) > 1) throw invalidImage();

    // This must decode successfully; a correct signature or readable header isn't enough.
    const original: OriginalImage = {
      ...(await encode(source, {
        width: MAX_OUTPUT_EDGE,
        height: MAX_OUTPUT_EDGE,
        fit: "inside",
      })),
      file: ORIGINAL_MEDIA_FILE,
    };
    const derivatives: DerivativeImage[] = [];
    for (const targetWidth of MEDIA_DERIVATIVE_WIDTHS) {
      if (targetWidth < original.width) {
        derivatives.push({
          ...(await encode(source, { width: targetWidth })),
          file: `${targetWidth}.webp`,
          targetWidth,
        });
      }
    }
    return { original, derivatives };
  } catch {
    throw invalidImage();
  }
}
