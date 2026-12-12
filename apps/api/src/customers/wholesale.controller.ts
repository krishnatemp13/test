import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApproveWholesaleBody,
  CustomerPageQuery,
  CustomerRecordId,
  RejectWholesaleBody,
  WholesaleApplicationListQuery,
} from "@shopbns/types";
import type { Request } from "express";
import { FullAdminSessionGuard } from "../auth/full-admin-session.guard";
import { parseWith } from "../core/validation/parse";
import { CustomersService } from "./customers.service";

@Controller("admin/wholesale")
@UseGuards(FullAdminSessionGuard)
export class WholesaleController {
  constructor(private readonly customers: CustomersService) {}

  @Get("program")
  @Header("Cache-Control", "private, no-store")
  program() {
    return this.customers.program();
  }

  @Get("missing-prices")
  @Header("Cache-Control", "private, no-store")
  missingPrices(@Query() query: unknown) {
    return this.customers.missingPrices(parseWith(CustomerPageQuery, query));
  }

  @Get("applications")
  @Header("Cache-Control", "private, no-store")
  applications(@Query() query: unknown) {
    return this.customers.listApplications(
      parseWith(WholesaleApplicationListQuery, query),
    );
  }

  @Get("applications/:id")
  @Header("Cache-Control", "private, no-store")
  application(@Param("id") id: string) {
    return this.customers.getApplication(parseWith(CustomerRecordId, id));
  }

  @Post("applications/:id/approve")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  approve(@Param("id") id: string, @Body() body: unknown, @Req() request: Request) {
    return this.customers.reviewApplication(
      parseWith(CustomerRecordId, id),
      { ...parseWith(ApproveWholesaleBody, body), decision: "APPROVED" },
      request.adminSession!.adminId,
    );
  }

  @Post("applications/:id/reject")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  reject(@Param("id") id: string, @Body() body: unknown, @Req() request: Request) {
    return this.customers.reviewApplication(
      parseWith(CustomerRecordId, id),
      { ...parseWith(RejectWholesaleBody, body), decision: "REJECTED" },
      request.adminSession!.adminId,
    );
  }
}
