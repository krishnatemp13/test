import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  SearchReindexBody,
  SearchSynonymsBody,
  SearchTestQueryBody,
} from "@shopbns/types";
import type { Request } from "express";
import { FullAdminSessionGuard } from "../auth/full-admin-session.guard";
import { parseWith } from "../core/validation/parse";
import { SearchService } from "./search.service";

@Controller("admin/search")
@UseGuards(FullAdminSessionGuard)
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get("status")
  status() {
    return this.search.status();
  }

  @Get("failures")
  failures() {
    return this.search.listFailures();
  }

  @Get("synonyms")
  synonyms() {
    return this.search.getSynonyms();
  }

  @Put("synonyms")
  saveSynonyms(@Req() req: Request, @Body() input: unknown) {
    return this.search.saveSynonyms(
      req.adminSession!.adminId,
      parseWith(SearchSynonymsBody, input),
    );
  }

  @Post("reindex")
  @HttpCode(202)
  reindex(@Req() req: Request, @Body() input: unknown) {
    parseWith(SearchReindexBody, input === undefined ? {} : input);
    return this.search.requestReindex(req.adminSession!.adminId);
  }

  @Post("test-query")
  @HttpCode(200)
  testQuery(@Body() input: unknown) {
    return this.search.testQuery(parseWith(SearchTestQueryBody, input));
  }
}
