import { S3Client } from "@aws-sdk/client-s3";
import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { EnvService } from "../core/config/env.service";
import { AdminMediaController, PublicMediaController } from "./media.controller";
import { MediaService } from "./media.service";
import { FilesystemMediaStorage, MediaStorage, S3MediaStorage } from "./media-storage";
import { parseMediaStorageConfig } from "./media-storage.config";

@Module({
  imports: [AuthModule],
  controllers: [AdminMediaController, PublicMediaController],
  providers: [
    MediaService,
    {
      provide: MediaStorage,
      inject: [EnvService],
      useFactory: (env: EnvService): MediaStorage => {
        const config = parseMediaStorageConfig(process.env, env);
        if (config.driver === "filesystem") {
          return new FilesystemMediaStorage(config.root, config.publicBaseUrl);
        }
        const client = new S3Client({
          endpoint: config.endpoint,
          region: config.region,
          forcePathStyle: config.forcePathStyle,
          requestChecksumCalculation: "WHEN_REQUIRED",
          responseChecksumValidation: "WHEN_REQUIRED",
        });
        return new S3MediaStorage(client, config.bucket, config.publicBaseUrl);
      },
    },
  ],
})
export class MediaModule {}
