import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBody, ApiConsumes } from "@nestjs/swagger";
import {
  MEDIA_UPLOAD_MAX_BYTES,
  MediaListQuery,
  type MediaListResponse,
  MediaUploadBody,
  type MediaUploadResponse,
} from "@shopbns/types";
import type { Request, Response } from "express";
import { FullAdminSessionGuard } from "../auth/full-admin-session.guard";
import { parseWith } from "../core/validation/parse";
import {
  MEDIA_IMAGE_CACHE_CONTROL,
  MEDIA_IMAGE_MIME_TYPE,
  PublicMediaParams,
} from "./media-objects";
import { MediaService } from "./media.service";

@Controller("admin/media")
@UseGuards(FullAdminSessionGuard)
export class AdminMediaController {
  constructor(private readonly media: MediaService) {}

  @Post()
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      required: ["file", "alt"],
      properties: {
        file: { type: "string", format: "binary" },
        alt: { type: "string", maxLength: 250 },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor("file", {
      limits: {
        // Multer/Busboy rejects at the limit; the processor also checks actual buffer bytes.
        fileSize: MEDIA_UPLOAD_MAX_BYTES + 1,
        files: 1,
        fields: 1,
        fieldSize: 1024,
        fieldNameSize: 16,
        parts: 3,
      },
    }),
  )
  upload(
    @Req() req: Request,
    @Body() body: unknown,
    @UploadedFile() file?: { buffer: unknown },
  ): Promise<MediaUploadResponse> {
    if (!file || !Buffer.isBuffer(file.buffer)) {
      throw new BadRequestException({
        code: "MEDIA_FILE_REQUIRED",
        message: "Send an image in the file field of a multipart form.",
      });
    }
    return this.media.upload(
      req.adminSession!.adminId,
      parseWith(MediaUploadBody, body),
      file.buffer,
    );
  }

  @Get()
  @Header("Cache-Control", "no-store")
  list(@Query() query: unknown): Promise<MediaListResponse> {
    return this.media.list(parseWith(MediaListQuery, query));
  }
}

@Controller("media")
export class PublicMediaController {
  constructor(private readonly media: MediaService) {}

  @Get(":assetId/:file")
  async get(
    @Param() params: unknown,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const parsed = PublicMediaParams.safeParse(params);
    if (!parsed.success) throw new NotFoundException();
    const image = await this.media.readLocal(parsed.data);
    // Override the default same-site CORP for these generated, intentionally public bytes only.
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", MEDIA_IMAGE_CACHE_CONTROL);
    return new StreamableFile(image, {
      type: MEDIA_IMAGE_MIME_TYPE,
      length: image.length,
    });
  }
}
