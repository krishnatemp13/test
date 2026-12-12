import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { CatalogueController } from "./catalogue.controller";
import { HierarchyService } from "./hierarchy.service";
import { ProductsReadService } from "./products-read.service";
import { ProductsWriteService } from "./products-write.service";

@Module({
  imports: [AuthModule],
  controllers: [CatalogueController],
  providers: [HierarchyService, ProductsReadService, ProductsWriteService],
})
export class CatalogueModule {}
