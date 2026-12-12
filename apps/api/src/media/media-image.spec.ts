import { MEDIA_UPLOAD_MAX_BYTES } from "@shopbns/types";
import sharp from "sharp";
import { encodeMediaImage } from "./media-image";

function image(width = 25, height = 40) {
  return sharp({ create: { width, height, channels: 3, background: "red" } });
}

describe("media image encoding", () => {
  it.each(["jpeg", "png", "webp"] as const)(
    "normalizes %s without upscaling",
    async (format) => {
      const input = await image().toFormat(format).toBuffer();
      const { original, derivatives } = await encodeMediaImage(input);
      expect(original).toMatchObject({ file: "original.webp", width: 25, height: 40 });
      expect(original.bytes).toBe(original.data.length);
      expect(await sharp(original.data).metadata()).toMatchObject({ format: "webp" });
      expect(derivatives).toEqual([]);
    },
  );

  it("applies EXIF orientation, caps dimensions, and drops metadata from all outputs", async () => {
    const input = await image(1800, 3000)
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    expect((await sharp(input).metadata()).exif).toBeDefined();
    const { original, derivatives } = await encodeMediaImage(input);
    expect(original).toMatchObject({ width: 2400, height: 1440 });
    expect(
      derivatives.map(({ targetWidth, width, height }) => [targetWidth, width, height]),
    ).toEqual([
      [1200, 1200, 720],
      [800, 800, 480],
      [400, 400, 240],
    ]);
    for (const output of [original, ...derivatives]) {
      const metadata = await sharp(output.data).metadata();
      expect(metadata.format).toBe("webp");
      expect(metadata.exif).toBeUndefined();
      expect(metadata.orientation).toBeUndefined();
    }
  });

  it("rejects unapproved formats and a JPEG with readable headers but a failed decode", async () => {
    const truncated = (await image().jpeg().toBuffer()).subarray(0, -2);
    expect((await sharp(truncated).metadata()).format).toBe("jpeg");
    for (const input of [Buffer.from("%PDF-1.4"), Buffer.from("<svg/>"), truncated]) {
      await expect(encodeMediaImage(input)).rejects.toMatchObject({
        response: { code: "INVALID_IMAGE" },
      });
    }
  });

  it("enforces the byte limit even when the decoded image itself would be tiny", async () => {
    const jpeg = await image().jpeg().toBuffer();
    const padded = Buffer.concat([
      jpeg,
      Buffer.alloc(MEDIA_UPLOAD_MAX_BYTES - jpeg.length + 1),
    ]);
    await expect(encodeMediaImage(padded)).rejects.toMatchObject({ status: 413 });
  });
});
