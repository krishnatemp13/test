import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { Logger, type OnModuleDestroy } from "@nestjs/common";
import type { MediaStorageProvider } from "@prisma/client";
import { mkdir, open, realpath, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { MediaImage } from "./media-image";
import {
  MEDIA_IMAGE_CACHE_CONTROL,
  MEDIA_IMAGE_MIME_TYPE,
  MediaAssetId,
  ORIGINAL_MEDIA_FILE,
  hasWebpSignature,
  mediaObjectKey,
  type PublicMediaParams,
} from "./media-objects";

export type DiscardUpload = () => Promise<void>;

export abstract class MediaStorage {
  abstract readonly provider: MediaStorageProvider;
  abstract publicUrl(key: string): string;
  // The returned function only discards files belonging to this new upload.
  abstract store(assetId: string, images: readonly MediaImage[]): Promise<DiscardUpload>;

  readLocal(_params: PublicMediaParams, _bytes: number): Promise<Buffer | null> {
    return Promise.resolve(null);
  }
}

const cleanupLogger = new Logger(MediaStorage.name);

export async function discardFailedUpload(
  assetId: string,
  discard: DiscardUpload,
): Promise<void> {
  try {
    await discard();
  } catch (error) {
    cleanupLogger.error(
      { assetId, errorType: error instanceof Error ? error.name : "unknown" },
      "Couldn't discard a failed media upload; storage reconciliation is needed.",
    );
  }
}

export class FilesystemMediaStorage extends MediaStorage {
  readonly provider = "FILESYSTEM";

  constructor(
    private readonly root: string,
    private readonly publicBaseUrl: string,
  ) {
    super();
  }

  publicUrl(key: string): string {
    return `${this.publicBaseUrl}/v1/${key}`;
  }

  async store(assetId: string, images: readonly MediaImage[]): Promise<DiscardUpload> {
    MediaAssetId.parse(assetId);
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const root = await realpath(this.root);
    const assetDir = dirname(join(root, mediaObjectKey(assetId, ORIGINAL_MEDIA_FILE)));
    const parent = dirname(assetDir);
    await mkdir(parent, { recursive: true, mode: 0o700 });
    if ((await realpath(parent)) !== parent) throw new Error("Unsafe media directory.");

    // Take exclusive ownership of this fresh directory before writing or compensating.
    await mkdir(assetDir, { mode: 0o700 });
    const discard = () => rm(assetDir, { recursive: true, force: true, maxRetries: 3 });
    try {
      for (const image of images) {
        await writeFile(join(assetDir, image.file), image.data, {
          flag: "wx",
          mode: 0o600,
          flush: true,
        });
      }
      return discard;
    } catch (error) {
      await discardFailedUpload(assetId, discard);
      throw error;
    }
  }

  override async readLocal(
    { assetId, file }: PublicMediaParams,
    bytes: number,
  ): Promise<Buffer | null> {
    try {
      const path = join(await realpath(this.root), mediaObjectKey(assetId, file));
      if ((await realpath(path)) !== path) return null;
      const handle = await open(path, "r");
      try {
        const stat = await handle.stat();
        if (!stat.isFile() || stat.size !== bytes) return null;
        const data = await handle.readFile();
        return data.length === bytes && hasWebpSignature(data) ? data : null;
      } finally {
        await handle.close();
      }
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "ENOENT" || code === "ENOTDIR") return null;
      throw error;
    }
  }
}

const S3_REQUEST_TIMEOUT_MS = 15_000;

export class S3MediaStorage extends MediaStorage implements OnModuleDestroy {
  readonly provider = "S3";

  constructor(
    private readonly client: S3Client,
    private readonly bucket: string,
    private readonly publicBaseUrl: string,
  ) {
    super();
  }

  publicUrl(key: string): string {
    return `${this.publicBaseUrl}/${key}`;
  }

  async store(assetId: string, images: readonly MediaImage[]): Promise<DiscardUpload> {
    MediaAssetId.parse(assetId);
    const objects: { Key: string; VersionId?: string }[] = [];
    const discard = async () => {
      const results = await Promise.allSettled(
        objects.map((object) =>
          this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, ...object }), {
            abortSignal: AbortSignal.timeout(S3_REQUEST_TIMEOUT_MS),
          }),
        ),
      );
      for (const result of results) if (result.status === "rejected") throw result.reason;
    };

    try {
      for (const image of images) {
        const key = mediaObjectKey(assetId, image.file);
        const result = await this.client.send(
          new PutObjectCommand({
            Bucket: this.bucket,
            Key: key,
            Body: image.data,
            ContentType: MEDIA_IMAGE_MIME_TYPE,
            ContentLength: image.bytes,
            CacheControl: MEDIA_IMAGE_CACHE_CONTROL,
            IfNoneMatch: "*",
          }),
          { abortSignal: AbortSignal.timeout(S3_REQUEST_TIMEOUT_MS) },
        );
        objects.push({ Key: key, VersionId: result.VersionId });
      }
      return discard;
    } catch (error) {
      // A failed or timed-out PUT doesn't establish ownership of its key.
      await discardFailedUpload(assetId, discard);
      cleanupLogger.warn(
        { assetId },
        "Media write failed; only confirmed objects were discarded.",
      );
      throw error;
    }
  }

  onModuleDestroy() {
    this.client.destroy();
  }
}
