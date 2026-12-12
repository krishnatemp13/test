import {
  Body,
  Controller,
  createParamDecorator,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UnauthorizedException,
  UseGuards,
  type ExecutionContext,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import {
  AttributeCreate,
  AttributeListQuery,
  AttributeUpdate,
  CatalogueEmpty,
  CatalogueIdParams,
  CatalogueListQuery,
  CatalogueOrderUpdate,
  CatalogueVariantParams,
  CategoryCreate,
  CategoryListQuery,
  CategoryUpdate,
  ParentCategoryCreate,
  ParentCategoryUpdate,
  ProductCreate,
  ProductListQuery,
  ProductStatusUpdate,
  ProductUpdate,
  VariantCreate,
  VariantUpdate,
} from "@shopbns/types";
import { FullAdminSessionGuard } from "../auth/full-admin-session.guard";
import { HierarchyService } from "./hierarchy.service";
import { ProductsReadService } from "./products-read.service";
import { ProductsWriteService } from "./products-write.service";

const Actor = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const { adminSession } = context.switchToHttp().getRequest<Request>();
  if (!adminSession) throw new UnauthorizedException();
  return adminSession.adminId;
});

@ApiTags("ERP catalogue")
@Controller("admin/catalogue")
@UseGuards(FullAdminSessionGuard)
export class CatalogueController {
  constructor(
    private readonly hierarchy: HierarchyService,
    private readonly read: ProductsReadService,
    private readonly write: ProductsWriteService,
  ) {}

  @Get("parents")
  listParents(@Query() query: unknown) {
    return this.hierarchy.listParents(CatalogueListQuery.parse(query));
  }
  @Get("parents/:id")
  getParent(@Param() params: unknown) {
    return this.hierarchy.getParent(CatalogueIdParams.parse(params).id);
  }
  @Post("parents")
  createParent(@Body() body: unknown, @Actor() actorId: string) {
    return this.hierarchy.createParent(ParentCategoryCreate.parse(body), actorId);
  }
  @Patch("parents/:id")
  updateParent(
    @Param() params: unknown,
    @Body() body: unknown,
    @Actor() actorId: string,
  ) {
    return this.hierarchy.updateParent(
      CatalogueIdParams.parse(params).id,
      ParentCategoryUpdate.parse(body),
      actorId,
    );
  }
  @Post("parents/reorder")
  @HttpCode(200)
  reorderParents(@Body() body: unknown, @Actor() actorId: string) {
    return this.hierarchy.reorder(
      "ParentCategory",
      CatalogueOrderUpdate.parse(body),
      actorId,
    );
  }

  @Get("categories")
  listCategories(@Query() query: unknown) {
    return this.hierarchy.listCategories(CategoryListQuery.parse(query));
  }
  @Get("categories/:id")
  getCategory(@Param() params: unknown) {
    return this.hierarchy.getCategory(CatalogueIdParams.parse(params).id);
  }
  @Post("categories")
  createCategory(@Body() body: unknown, @Actor() actorId: string) {
    return this.hierarchy.createCategory(CategoryCreate.parse(body), actorId);
  }
  @Patch("categories/:id")
  updateCategory(
    @Param() params: unknown,
    @Body() body: unknown,
    @Actor() actorId: string,
  ) {
    return this.hierarchy.updateCategory(
      CatalogueIdParams.parse(params).id,
      CategoryUpdate.parse(body),
      actorId,
    );
  }
  @Post("categories/reorder")
  @HttpCode(200)
  reorderCategories(@Body() body: unknown, @Actor() actorId: string) {
    return this.hierarchy.reorder("Category", CatalogueOrderUpdate.parse(body), actorId);
  }

  @Get("attributes")
  listAttributes(@Query() query: unknown) {
    return this.hierarchy.listAttributes(AttributeListQuery.parse(query));
  }
  @Get("attributes/:id")
  getAttribute(@Param() params: unknown) {
    return this.hierarchy.getAttribute(CatalogueIdParams.parse(params).id);
  }
  @Post("attributes")
  createAttribute(@Body() body: unknown, @Actor() actorId: string) {
    return this.hierarchy.createAttribute(AttributeCreate.parse(body), actorId);
  }
  @Patch("attributes/:id")
  updateAttribute(
    @Param() params: unknown,
    @Body() body: unknown,
    @Actor() actorId: string,
  ) {
    return this.hierarchy.updateAttribute(
      CatalogueIdParams.parse(params).id,
      AttributeUpdate.parse(body),
      actorId,
    );
  }

  @Get("products")
  listProducts(@Query() query: unknown) {
    return this.read.list(ProductListQuery.parse(query));
  }
  @Get("products/:id")
  getProduct(@Param() params: unknown) {
    return this.read.get(CatalogueIdParams.parse(params).id);
  }
  @Get("products/:id/publish-check")
  publishCheck(@Param() params: unknown) {
    return this.read.publishCheck(CatalogueIdParams.parse(params).id);
  }
  @Get("products/:id/preview")
  previewProduct(@Param() params: unknown) {
    return this.read.preview(CatalogueIdParams.parse(params).id);
  }
  @Post("products")
  createProduct(@Body() body: unknown, @Actor() actorId: string) {
    return this.write.create(ProductCreate.parse(body), actorId);
  }
  @Patch("products/:id")
  updateProduct(
    @Param() params: unknown,
    @Body() body: unknown,
    @Actor() actorId: string,
  ) {
    return this.write.update(
      CatalogueIdParams.parse(params).id,
      ProductUpdate.parse(body),
      actorId,
    );
  }
  @Post("products/:id/status")
  @HttpCode(200)
  productStatus(
    @Param() params: unknown,
    @Body() body: unknown,
    @Actor() actorId: string,
  ) {
    return this.write.setStatus(
      CatalogueIdParams.parse(params).id,
      ProductStatusUpdate.parse(body),
      actorId,
    );
  }
  @Post("products/:id/duplicate")
  duplicate(@Param() params: unknown, @Body() body: unknown, @Actor() actorId: string) {
    CatalogueEmpty.parse(body);
    return this.write.duplicate(CatalogueIdParams.parse(params).id, actorId);
  }
  @Post("products/:id/variants")
  addVariant(@Param() params: unknown, @Body() body: unknown, @Actor() actorId: string) {
    return this.write.addVariant(
      CatalogueIdParams.parse(params).id,
      VariantCreate.parse(body),
      actorId,
    );
  }
  @Patch("products/:id/variants/:variantId")
  updateVariant(
    @Param() params: unknown,
    @Body() body: unknown,
    @Actor() actorId: string,
  ) {
    const { id, variantId } = CatalogueVariantParams.parse(params);
    return this.write.updateVariant(id, variantId, VariantUpdate.parse(body), actorId);
  }
}
