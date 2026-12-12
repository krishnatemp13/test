import {
  Body,
  Controller,
  Get,
  Header,
  PayloadTooLargeException,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ContentReferenceQuery,
  storeContentLimits,
  StoreContentUpdateBody,
} from "@shopbns/types";
import type { Request } from "express";
import { FullAdminSessionGuard } from "../auth/full-admin-session.guard";
import { parseWith } from "../core/validation/parse";
import { ContentService } from "./content.service";

@Controller("admin/content")
@UseGuards(FullAdminSessionGuard)
export class ContentController {
  constructor(private readonly content: ContentService) {}

  @Get()
  @Header("Cache-Control", "no-store")
  get() {
    return this.content.get();
  }

  @Put()
  update(@Body() body: unknown, @Req() req: Request) {
    if (Buffer.byteLength(JSON.stringify(body ?? null)) > storeContentLimits.bodyBytes) {
      throw new PayloadTooLargeException({
        code: "CONTENT_TOO_LARGE",
        message: "Shorten the content before saving (90 KB maximum).",
      });
    }
    return this.content.update(
      parseWith(StoreContentUpdateBody, body),
      req.adminSession!.adminId,
    );
  }

  @Get("preview")
  @Header("Cache-Control", "no-store")
  preview() {
    return this.content.preview();
  }

  @Get("references")
  @Header("Cache-Control", "no-store")
  references(@Query() query: unknown) {
    const { kind, q } = parseWith(ContentReferenceQuery, query);
    return this.content.references(kind, q);
  }
}
