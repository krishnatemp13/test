import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../core/prisma/prisma.module";
import { MeiliSearch } from "./meili-search";
import { SEARCH_CONFIG, readSearchConfig } from "./search-config";
import { SearchIndexProcessor } from "./search-index.processor";
import { SearchController } from "./search.controller";
import { SearchService } from "./search.service";
import { SearchWorker } from "./search-worker";

@Module({
  imports: [AuthModule, AuditModule, PrismaModule],
  controllers: [SearchController],
  providers: [
    { provide: SEARCH_CONFIG, useFactory: () => readSearchConfig() },
    MeiliSearch,
    SearchService,
    SearchIndexProcessor,
    SearchWorker,
  ],
})
export class SearchModule {}
