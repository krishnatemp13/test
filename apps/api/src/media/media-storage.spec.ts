import { DeleteObjectCommand, PutObjectCommand, type S3Client } from "@aws-sdk/client-s3";
import type { MediaImage } from "./media-image";
import { S3MediaStorage } from "./media-storage";
import { parseMediaStorageConfig } from "./media-storage.config";

const assetId = "0677cf18-133c-46d9-b6ea-57f2be5fe1bd";
const originalKey = `media/${assetId}/original.webp`;
const fixture = { bytes: 4, data: Buffer.from("test"), width: 800, height: 800 };
const images: readonly MediaImage[] = [
  { ...fixture, file: "original.webp" },
  { ...fixture, file: "400.webp", targetWidth: 400, width: 400, height: 400 },
];

describe("S3 media storage", () => {
  it("discards only confirmed writes (including their version) when a later write fails", async () => {
    const error = new Error("Object store unavailable");
    const send = jest.fn(async (command: PutObjectCommand | DeleteObjectCommand) => {
      if (command instanceof PutObjectCommand) {
        if (command.input.Key !== originalKey) throw error;
        return { VersionId: "first-version" };
      }
      return {};
    });
    const storage = new S3MediaStorage(
      { send } as unknown as S3Client,
      "test-media",
      "https://cdn.example.com",
    );
    expect(storage.publicUrl(originalKey)).toBe(`https://cdn.example.com/${originalKey}`);
    await expect(storage.store(assetId, images)).rejects.toBe(error);
    expect(send.mock.calls).toHaveLength(3);
    expect(send.mock.calls[0]?.[0].input).toMatchObject({
      Bucket: "test-media",
      Key: originalKey,
      ContentType: "image/webp",
      IfNoneMatch: "*",
    });
    const discard = send.mock.calls[2]?.[0];
    expect(discard).toBeInstanceOf(DeleteObjectCommand);
    expect(discard?.input).toEqual({
      Bucket: "test-media",
      Key: originalKey,
      VersionId: "first-version",
    });
  });

  it("fails closed on missing production S3 settings and accepts a compatible TLS endpoint", () => {
    const production = { nodeEnv: "production", port: 4000 } as const;
    expect(() => parseMediaStorageConfig({}, production)).toThrow(
      "MEDIA_STORAGE_DRIVER=s3",
    );
    expect(() =>
      parseMediaStorageConfig({ MEDIA_STORAGE_DRIVER: "s3" }, production),
    ).toThrow("MEDIA_S3_BUCKET");
    expect(
      parseMediaStorageConfig(
        {
          MEDIA_STORAGE_DRIVER: "s3",
          MEDIA_PUBLIC_BASE_URL: "https://cdn.example.com/shop/",
          MEDIA_S3_BUCKET: "test-media",
          MEDIA_S3_ENDPOINT: "https://objects.example.com",
          MEDIA_S3_FORCE_PATH_STYLE: "true",
          MEDIA_S3_REGION: "auto",
        },
        production,
      ),
    ).toMatchObject({
      driver: "s3",
      publicBaseUrl: "https://cdn.example.com/shop",
      region: "auto",
      forcePathStyle: true,
    });
  });
});
