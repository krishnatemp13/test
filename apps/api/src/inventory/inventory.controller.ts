import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  InventoryAdjustBody,
  InventoryCsvApplyBody,
  InventoryCsvPreviewBody,
  InventoryHistoryQuery,
  InventoryListQuery,
  InventoryVariantParams,
  type InventoryAdjustmentDto,
  type InventoryCsvApplyDto,
  type InventoryCsvPreviewDto,
  type InventoryHistoryDto,
  type InventoryItemDto,
  type InventoryListDto,
} from "@shopbns/types";
import type { Request } from "express";
import { FullAdminSessionGuard } from "../auth/full-admin-session.guard";
import { parseWith } from "../core/validation/parse";
import { InventoryService } from "./inventory.service";

@Controller("admin/inventory")
@UseGuards(FullAdminSessionGuard)
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  list(@Query() query: unknown): Promise<InventoryListDto> {
    return this.inventory.list(parseWith(InventoryListQuery, query));
  }

  @Get(":variantId")
  @Header("Cache-Control", "private, no-store")
  get(@Param() params: unknown): Promise<InventoryItemDto> {
    return this.inventory.get(parseWith(InventoryVariantParams, params).variantId);
  }

  @Get(":variantId/movements")
  @Header("Cache-Control", "private, no-store")
  history(
    @Param() params: unknown,
    @Query() query: unknown,
  ): Promise<InventoryHistoryDto> {
    return this.inventory.history(
      parseWith(InventoryVariantParams, params).variantId,
      parseWith(InventoryHistoryQuery, query),
    );
  }

  @Post(":variantId/adjustments")
  adjust(
    @Param() params: unknown,
    @Body() body: unknown,
    @Req() req: Request,
  ): Promise<InventoryAdjustmentDto> {
    return this.inventory.adjust(
      parseWith(InventoryVariantParams, params).variantId,
      parseWith(InventoryAdjustBody, body),
      req.adminSession!.adminId,
    );
  }

  @Post("csv/preview")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "private, no-store")
  previewCsv(
    @Body() body: unknown,
    @Req() req: Request,
  ): Promise<InventoryCsvPreviewDto> {
    return this.inventory.previewCsv(
      parseWith(InventoryCsvPreviewBody, body),
      req.adminSession!.adminId,
    );
  }

  @Post("csv/apply")
  @HttpCode(HttpStatus.OK)
  applyCsv(@Body() body: unknown, @Req() req: Request): Promise<InventoryCsvApplyDto> {
    return this.inventory.applyCsv(
      parseWith(InventoryCsvApplyBody, body),
      req.adminSession!.adminId,
    );
  }
}
