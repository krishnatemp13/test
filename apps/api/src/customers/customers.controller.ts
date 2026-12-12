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
  AddCustomerNoteBody,
  CreateCustomerBody,
  CustomerListQuery,
  CustomerPageQuery,
  CustomerReasonBody,
  CustomerRecordId,
  CustomerSearchBody,
  RevokeWholesaleBody,
} from "@shopbns/types";
import type { Request } from "express";
import { FullAdminSessionGuard } from "../auth/full-admin-session.guard";
import { parseWith } from "../core/validation/parse";
import { CustomersService } from "./customers.service";

@Controller("admin/customers")
@UseGuards(FullAdminSessionGuard)
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  list(@Query() query: unknown) {
    return this.customers.list(parseWith(CustomerListQuery, query));
  }

  @Post("search")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  search(@Body() body: unknown) {
    return this.customers.list(parseWith(CustomerSearchBody, body));
  }

  @Post()
  @Header("Cache-Control", "private, no-store")
  create(@Body() body: unknown, @Req() request: Request) {
    return this.customers.create(
      parseWith(CreateCustomerBody, body),
      request.adminSession!.adminId,
    );
  }

  @Get(":id")
  @Header("Cache-Control", "private, no-store")
  profile(@Param("id") id: string) {
    return this.customers.get(parseWith(CustomerRecordId, id));
  }

  @Get(":id/notes")
  @Header("Cache-Control", "private, no-store")
  notes(@Param("id") id: string, @Query() query: unknown) {
    return this.customers.notes(
      parseWith(CustomerRecordId, id),
      parseWith(CustomerPageQuery, query),
    );
  }

  @Post(":id/notes")
  @Header("Cache-Control", "private, no-store")
  addNote(@Param("id") id: string, @Body() body: unknown, @Req() request: Request) {
    return this.customers.addNote(
      parseWith(CustomerRecordId, id),
      parseWith(AddCustomerNoteBody, body),
      request.adminSession!.adminId,
    );
  }

  @Get(":id/wholesale-history")
  @Header("Cache-Control", "private, no-store")
  history(@Param("id") id: string, @Query() query: unknown) {
    return this.customers.history(
      parseWith(CustomerRecordId, id),
      parseWith(CustomerPageQuery, query),
    );
  }

  @Post(":id/block")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  block(@Param("id") id: string, @Body() body: unknown, @Req() request: Request) {
    return this.customers.changeBlock(
      parseWith(CustomerRecordId, id),
      parseWith(CustomerReasonBody, body),
      true,
      request.adminSession!.adminId,
    );
  }

  @Post(":id/unblock")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  unblock(@Param("id") id: string, @Body() body: unknown, @Req() request: Request) {
    return this.customers.changeBlock(
      parseWith(CustomerRecordId, id),
      parseWith(CustomerReasonBody, body),
      false,
      request.adminSession!.adminId,
    );
  }

  @Post(":id/wholesale/grant")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  grant(@Param("id") id: string, @Body() body: unknown, @Req() request: Request) {
    return this.customers.changeAccess(
      parseWith(CustomerRecordId, id),
      parseWith(CustomerReasonBody, body),
      "WHOLESALE_GRANTED",
      request.adminSession!.adminId,
    );
  }

  @Post(":id/wholesale/revoke")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  revoke(@Param("id") id: string, @Body() body: unknown, @Req() request: Request) {
    return this.customers.changeAccess(
      parseWith(CustomerRecordId, id),
      parseWith(RevokeWholesaleBody, body),
      "WHOLESALE_REVOKED",
      request.adminSession!.adminId,
    );
  }
}
