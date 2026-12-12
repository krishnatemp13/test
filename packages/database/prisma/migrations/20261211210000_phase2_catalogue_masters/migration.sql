-- CreateEnum
CREATE TYPE "CatalogueStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "VariantStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "AttributeType" AS ENUM ('TEXT', 'SELECT');

-- CreateEnum
CREATE TYPE "SlugTarget" AS ENUM ('PARENT', 'CATEGORY', 'PRODUCT');

-- CreateEnum
CREATE TYPE "CustomerStatus" AS ENUM ('ACTIVE', 'BLOCKED');

-- CreateEnum
CREATE TYPE "WholesaleStatus" AS ENUM ('NONE', 'REQUESTED', 'APPROVED', 'REJECTED', 'REVOKED');

-- CreateEnum
CREATE TYPE "WholesaleApplicationStatus" AS ENUM ('REQUESTED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "WholesaleBuyerType" AS ENUM ('RETAIL_SHOP', 'TEMPLE_OR_TRUST', 'EVENT_OR_BULK_GIFTING', 'RESELLER', 'OTHER');

-- CreateEnum
CREATE TYPE "WholesaleMonthlyOrderValue" AS ENUM ('UNDER_10000', 'FROM_10000_TO_50000', 'ABOVE_50000');

-- CreateEnum
CREATE TYPE "StockMovementReason" AS ENUM ('RECEIVED', 'DAMAGED', 'COUNTED', 'RETURNED', 'ORDER', 'CANCEL', 'OTHER');

-- CreateEnum
CREATE TYPE "MediaKind" AS ENUM ('IMAGE');

-- CreateEnum
CREATE TYPE "MediaStorageProvider" AS ENUM ('FILESYSTEM', 'S3');

-- CreateEnum
CREATE TYPE "SearchReindexPhase" AS ENUM ('IDLE', 'QUEUED', 'INDEXING', 'SCANNING_INDEX', 'RECONCILING', 'COMPLETE');

-- CreateEnum
CREATE TYPE "StoreContentStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "StoreFeaturedCategoryKind" AS ENUM ('PARENT_CATEGORY', 'CATEGORY');

-- CreateEnum
CREATE TYPE "StoreMenuLocation" AS ENUM ('HEADER', 'FOOTER');

-- CreateEnum
CREATE TYPE "StoreContentTargetKind" AS ENUM ('URL', 'PARENT_CATEGORY', 'CATEGORY', 'PRODUCT', 'PAGE');

-- CreateEnum
CREATE TYPE "StorePageKind" AS ENUM ('INFO', 'POLICY');

-- CreateEnum
CREATE TYPE "StorePageBlockKind" AS ENUM ('HEADING', 'PARAGRAPH');

-- CreateTable
CREATE TABLE "ParentCategory" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "imageId" TEXT,
    "seoTitle" TEXT,
    "seoDescription" TEXT,
    "status" "CatalogueStatus" NOT NULL DEFAULT 'DRAFT',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "showInMenu" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ParentCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "parentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "imageId" TEXT,
    "seoTitle" TEXT,
    "seoDescription" TEXT,
    "status" "CatalogueStatus" NOT NULL DEFAULT 'DRAFT',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "filterKeys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "shortDescription" TEXT NOT NULL DEFAULT '',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "attributes" JSONB NOT NULL DEFAULT '{}',
    "optionDefinitions" JSONB NOT NULL DEFAULT '[]',
    "seoTitle" TEXT,
    "seoDescription" TEXT,
    "youtubeUrl" TEXT,
    "sizeGuideId" TEXT,
    "status" "CatalogueStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductCategory" (
    "productId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ProductCategory_pkey" PRIMARY KEY ("productId","categoryId")
);

-- CreateTable
CREATE TABLE "ProductVariant" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "options" JSONB NOT NULL DEFAULT '{}',
    "retailPricePaise" INTEGER NOT NULL,
    "compareAtPricePaise" INTEGER,
    "wholesalePricePaise" INTEGER,
    "wholesaleMinQty" INTEGER NOT NULL DEFAULT 1,
    "weightGrams" INTEGER,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "status" "VariantStatus" NOT NULL DEFAULT 'ACTIVE',
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductVariant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductMedia" (
    "productId" TEXT NOT NULL,
    "mediaId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "ProductMedia_pkey" PRIMARY KEY ("productId","mediaId")
);

-- CreateTable
CREATE TABLE "Attribute" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "type" "AttributeType" NOT NULL DEFAULT 'TEXT',
    "values" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Attribute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SlugRedirect" (
    "fromPath" TEXT NOT NULL,
    "targetType" "SlugTarget" NOT NULL,
    "targetId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SlugRedirect_pkey" PRIMARY KEY ("fromPath")
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerifiedAt" TIMESTAMP(3),
    "whatsappNumber" TEXT,
    "status" "CustomerStatus" NOT NULL DEFAULT 'ACTIVE',
    "blockedAt" TIMESTAMP(3),
    "blockReason" TEXT,
    "wholesaleStatus" "WholesaleStatus" NOT NULL DEFAULT 'NONE',
    "wholesaleReapplyAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerNote" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "authorAdminId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WholesaleApplication" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "businessName" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "buyerType" "WholesaleBuyerType" NOT NULL,
    "categoriesInterested" TEXT[],
    "expectedMonthlyOrderValue" "WholesaleMonthlyOrderValue",
    "gstNumber" TEXT,
    "applicantNote" TEXT,
    "status" "WholesaleApplicationStatus" NOT NULL DEFAULT 'REQUESTED',
    "reviewedAt" TIMESTAMP(3),
    "reviewedByAdminId" TEXT,
    "decisionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WholesaleApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Inventory" (
    "variantId" TEXT NOT NULL,
    "onHand" INTEGER NOT NULL DEFAULT 0,
    "held" INTEGER NOT NULL DEFAULT 0,
    "lowStockLevel" INTEGER NOT NULL DEFAULT 5,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Inventory_pkey" PRIMARY KEY ("variantId")
);

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "previousOnHand" INTEGER NOT NULL,
    "delta" INTEGER NOT NULL,
    "finalOnHand" INTEGER NOT NULL,
    "reason" "StockMovementReason" NOT NULL,
    "note" TEXT,
    "orderId" TEXT,
    "actorType" TEXT NOT NULL,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Media" (
    "id" TEXT NOT NULL,
    "kind" "MediaKind" NOT NULL DEFAULT 'IMAGE',
    "storageProvider" "MediaStorageProvider" NOT NULL,
    "storageKey" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "alt" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "bytes" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MediaDerivative" (
    "mediaId" TEXT NOT NULL,
    "targetWidth" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "bytes" INTEGER NOT NULL,

    CONSTRAINT "MediaDerivative_pkey" PRIMARY KEY ("mediaId","targetWidth")
);

-- CreateTable
CREATE TABLE "SearchOutbox" (
    "productId" TEXT NOT NULL,
    "revision" TEXT NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastFailureCode" TEXT,
    "lastFailedAt" TIMESTAMP(3),

    CONSTRAINT "SearchOutbox_pkey" PRIMARY KEY ("productId")
);

-- CreateTable
CREATE TABLE "SearchIndexState" (
    "id" TEXT NOT NULL,
    "synonymGroups" JSONB NOT NULL DEFAULT '[]',
    "synonymRevision" INTEGER NOT NULL DEFAULT 0,
    "appliedSynonymRevision" INTEGER NOT NULL DEFAULT -1,
    "settingsAttempts" INTEGER NOT NULL DEFAULT 0,
    "settingsRetryAt" TIMESTAMP(3),
    "settingsFailureCode" TEXT,
    "settingsFailedAt" TIMESTAMP(3),
    "lastIndexedAt" TIMESTAMP(3),
    "reindexPhase" "SearchReindexPhase" NOT NULL DEFAULT 'IDLE',
    "reindexRequestedAt" TIMESTAMP(3),
    "reindexStartedAt" TIMESTAMP(3),
    "reindexCompletedAt" TIMESTAMP(3),
    "reindexCursor" TEXT,
    "reindexOffset" INTEGER NOT NULL DEFAULT 0,
    "reindexIndexed" INTEGER NOT NULL DEFAULT 0,
    "reindexRemoved" INTEGER NOT NULL DEFAULT 0,
    "reindexAttempts" INTEGER NOT NULL DEFAULT 0,
    "reindexRetryAt" TIMESTAMP(3),
    "reindexFailureCode" TEXT,
    "reindexFailedAt" TIMESTAMP(3),

    CONSTRAINT "SearchIndexState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SearchReindexCandidate" (
    "productId" TEXT NOT NULL,

    CONSTRAINT "SearchReindexCandidate_pkey" PRIMARY KEY ("productId")
);

-- CreateTable
CREATE TABLE "StoreSettings" (
    "id" TEXT NOT NULL DEFAULT 'store',
    "version" INTEGER NOT NULL DEFAULT 1,
    "shopName" TEXT NOT NULL DEFAULT 'ShopWithBNS',
    "address" TEXT,
    "phone" TEXT,
    "whatsappNumber" TEXT,
    "email" TEXT,
    "hours" TEXT,
    "mapUrl" TEXT,
    "deliveryEnabled" BOOLEAN NOT NULL DEFAULT false,
    "deliveryFlatFeePaise" INTEGER NOT NULL DEFAULT 0,
    "freeDeliveryThresholdPaise" INTEGER,
    "storePickupEnabled" BOOLEAN NOT NULL DEFAULT false,
    "blockedPincodes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "cashOnDeliveryEnabled" BOOLEAN NOT NULL DEFAULT false,
    "cashOnDeliveryLimitPaise" INTEGER,
    "cashOnDeliveryFeePaise" INTEGER NOT NULL DEFAULT 0,
    "wholesaleProgramEnabled" BOOLEAN NOT NULL DEFAULT false,
    "wholesaleApplyLinkVisible" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreContent" (
    "id" TEXT NOT NULL DEFAULT 'store',
    "version" INTEGER NOT NULL DEFAULT 1,
    "announcementActive" BOOLEAN NOT NULL DEFAULT false,
    "announcementText" TEXT,
    "announcementTargetKind" "StoreContentTargetKind",
    "announcementTargetValue" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreContent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreBanner" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "imageId" TEXT,
    "mobileImageId" TEXT,
    "targetKind" "StoreContentTargetKind",
    "targetValue" TEXT,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "status" "StoreContentStatus" NOT NULL DEFAULT 'DRAFT',
    "position" INTEGER NOT NULL,

    CONSTRAINT "StoreBanner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreFeaturedCategory" (
    "contentId" TEXT NOT NULL,
    "kind" "StoreFeaturedCategoryKind" NOT NULL,
    "categoryId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "StoreFeaturedCategory_pkey" PRIMARY KEY ("contentId","kind","categoryId")
);

-- CreateTable
CREATE TABLE "StoreFeaturedProduct" (
    "contentId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "StoreFeaturedProduct_pkey" PRIMARY KEY ("contentId","productId")
);

-- CreateTable
CREATE TABLE "StoreMenuItem" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "location" "StoreMenuLocation" NOT NULL,
    "label" TEXT NOT NULL,
    "targetKind" "StoreContentTargetKind",
    "targetValue" TEXT,
    "status" "StoreContentStatus" NOT NULL DEFAULT 'DRAFT',
    "position" INTEGER NOT NULL,

    CONSTRAINT "StoreMenuItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreMenuChild" (
    "id" TEXT NOT NULL,
    "menuItemId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "targetKind" "StoreContentTargetKind" NOT NULL,
    "targetValue" TEXT NOT NULL,
    "status" "StoreContentStatus" NOT NULL DEFAULT 'DRAFT',
    "position" INTEGER NOT NULL,

    CONSTRAINT "StoreMenuChild_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StorePage" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "kind" "StorePageKind" NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "status" "StoreContentStatus" NOT NULL DEFAULT 'DRAFT',
    "position" INTEGER NOT NULL,

    CONSTRAINT "StorePage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StorePageBlock" (
    "pageId" TEXT NOT NULL,
    "kind" "StorePageBlockKind" NOT NULL,
    "text" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "StorePageBlock_pkey" PRIMARY KEY ("pageId","position")
);

-- CreateIndex
CREATE UNIQUE INDEX "ParentCategory_slug_key" ON "ParentCategory"("slug");

-- CreateIndex
CREATE INDEX "ParentCategory_status_sortOrder_id_idx" ON "ParentCategory"("status", "sortOrder", "id");

-- CreateIndex
CREATE INDEX "ParentCategory_imageId_idx" ON "ParentCategory"("imageId");

-- CreateIndex
CREATE INDEX "Category_parentId_status_sortOrder_id_idx" ON "Category"("parentId", "status", "sortOrder", "id");

-- CreateIndex
CREATE INDEX "Category_status_sortOrder_id_idx" ON "Category"("status", "sortOrder", "id");

-- CreateIndex
CREATE INDEX "Category_imageId_idx" ON "Category"("imageId");

-- CreateIndex
CREATE UNIQUE INDEX "Category_parentId_slug_key" ON "Category"("parentId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "Product_slug_key" ON "Product"("slug");

-- CreateIndex
CREATE INDEX "Product_name_id_idx" ON "Product"("name", "id");

-- CreateIndex
CREATE INDEX "Product_status_name_id_idx" ON "Product"("status", "name", "id");

-- CreateIndex
CREATE INDEX "Product_sizeGuideId_idx" ON "Product"("sizeGuideId");

-- CreateIndex
CREATE INDEX "Product_tags_idx" ON "Product" USING GIN ("tags");

-- CreateIndex
CREATE INDEX "ProductCategory_categoryId_productId_idx" ON "ProductCategory"("categoryId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductVariant_sku_key" ON "ProductVariant"("sku");

-- CreateIndex
CREATE INDEX "ProductVariant_productId_status_sortOrder_id_idx" ON "ProductVariant"("productId", "status", "sortOrder", "id");

-- CreateIndex
CREATE INDEX "ProductMedia_mediaId_idx" ON "ProductMedia"("mediaId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductMedia_productId_sortOrder_key" ON "ProductMedia"("productId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "Attribute_key_key" ON "Attribute"("key");

-- CreateIndex
CREATE INDEX "SlugRedirect_targetType_targetId_idx" ON "SlugRedirect"("targetType", "targetId");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_email_key" ON "Customer"("email");

-- CreateIndex
CREATE INDEX "Customer_createdAt_id_idx" ON "Customer"("createdAt" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "Customer_status_createdAt_id_idx" ON "Customer"("status", "createdAt" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "Customer_wholesaleStatus_createdAt_id_idx" ON "Customer"("wholesaleStatus", "createdAt" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "CustomerNote_customerId_createdAt_id_idx" ON "CustomerNote"("customerId", "createdAt" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "WholesaleApplication_customerId_createdAt_id_idx" ON "WholesaleApplication"("customerId", "createdAt" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "WholesaleApplication_status_createdAt_id_idx" ON "WholesaleApplication"("status", "createdAt", "id");

-- CreateIndex
CREATE INDEX "WholesaleApplication_createdAt_id_idx" ON "WholesaleApplication"("createdAt", "id");

-- CreateIndex
CREATE INDEX "StockMovement_variantId_createdAt_id_idx" ON "StockMovement"("variantId", "createdAt" DESC, "id" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "Media_storageKey_key" ON "Media"("storageKey");

-- CreateIndex
CREATE INDEX "Media_createdAt_id_idx" ON "Media"("createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "MediaDerivative_storageKey_key" ON "MediaDerivative"("storageKey");

-- CreateIndex
CREATE INDEX "SearchOutbox_availableAt_productId_idx" ON "SearchOutbox"("availableAt", "productId");

-- CreateIndex
CREATE INDEX "SearchOutbox_lastFailedAt_productId_idx" ON "SearchOutbox"("lastFailedAt", "productId");

-- CreateIndex
CREATE INDEX "StoreBanner_contentId_status_startsAt_endsAt_idx" ON "StoreBanner"("contentId", "status", "startsAt", "endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "StoreBanner_contentId_position_key" ON "StoreBanner"("contentId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "StoreFeaturedCategory_contentId_position_key" ON "StoreFeaturedCategory"("contentId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "StoreFeaturedProduct_contentId_position_key" ON "StoreFeaturedProduct"("contentId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "StoreMenuItem_contentId_location_position_key" ON "StoreMenuItem"("contentId", "location", "position");

-- CreateIndex
CREATE UNIQUE INDEX "StoreMenuChild_menuItemId_position_key" ON "StoreMenuChild"("menuItemId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "StorePage_contentId_slug_key" ON "StorePage"("contentId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "StorePage_contentId_position_key" ON "StorePage"("contentId", "position");

-- AddForeignKey
ALTER TABLE "ParentCategory" ADD CONSTRAINT "ParentCategory_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "Media"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "ParentCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "Media"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_sizeGuideId_fkey" FOREIGN KEY ("sizeGuideId") REFERENCES "Media"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductCategory" ADD CONSTRAINT "ProductCategory_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductCategory" ADD CONSTRAINT "ProductCategory_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductMedia" ADD CONSTRAINT "ProductMedia_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductMedia" ADD CONSTRAINT "ProductMedia_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "Media"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerNote" ADD CONSTRAINT "CustomerNote_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WholesaleApplication" ADD CONSTRAINT "WholesaleApplication_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Inventory" ADD CONSTRAINT "Inventory_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "Inventory"("variantId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaDerivative" ADD CONSTRAINT "MediaDerivative_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "Media"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreBanner" ADD CONSTRAINT "StoreBanner_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "StoreContent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreFeaturedCategory" ADD CONSTRAINT "StoreFeaturedCategory_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "StoreContent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreFeaturedProduct" ADD CONSTRAINT "StoreFeaturedProduct_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "StoreContent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreMenuItem" ADD CONSTRAINT "StoreMenuItem_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "StoreContent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreMenuChild" ADD CONSTRAINT "StoreMenuChild_menuItemId_fkey" FOREIGN KEY ("menuItemId") REFERENCES "StoreMenuItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StorePage" ADD CONSTRAINT "StorePage_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "StoreContent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StorePageBlock" ADD CONSTRAINT "StorePageBlock_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "StorePage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Prisma cannot represent these PostgreSQL constraints and partial indexes.
CREATE UNIQUE INDEX "ProductCategory_one_primary_idx" ON "ProductCategory" ("productId") WHERE "isPrimary";
CREATE UNIQUE INDEX "WholesaleApplication_one_open_idx" ON "WholesaleApplication" ("customerId") WHERE "status" = 'REQUESTED';
CREATE INDEX "Inventory_sold_out_variant_idx" ON "Inventory" ("variantId") WHERE "onHand" = "held";
CREATE INDEX "Inventory_low_stock_variant_idx" ON "Inventory" ("variantId") WHERE "onHand" > "held" AND "onHand" - "held" <= "lowStockLevel";

ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_prices_and_quantity_check" CHECK (
  "retailPricePaise" > 0 AND ("compareAtPricePaise" IS NULL OR "compareAtPricePaise" >= "retailPricePaise")
  AND ("wholesalePricePaise" IS NULL OR "wholesalePricePaise" BETWEEN 1 AND "retailPricePaise")
  AND "wholesaleMinQty" >= 1 AND coalesce("weightGrams", 0) >= 0 AND "sortOrder" >= 0 AND "version" >= 1
  AND "sku" ~ '^[A-Z0-9][A-Z0-9._-]{0,127}$' AND jsonb_typeof("options") = 'object'
);
ALTER TABLE "Inventory" ADD CONSTRAINT "Inventory_stock_bounds_check" CHECK (
  "onHand" >= 0 AND "held" >= 0 AND "held" <= "onHand" AND "lowStockLevel" >= 0 AND "version" >= 1
);
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_quantity_check" CHECK (
  "previousOnHand" >= 0 AND "finalOnHand" >= 0 AND "delta" <> 0
  AND "previousOnHand"::bigint + "delta"::bigint = "finalOnHand"::bigint
);
ALTER TABLE "Product" ADD CONSTRAINT "Product_fields_check" CHECK (
  length(trim("name")) > 0 AND length(trim("slug")) > 0 AND "version" >= 1
  AND jsonb_typeof("attributes") = 'object' AND jsonb_typeof("optionDefinitions") = 'array'
  AND ("status" <> 'PUBLISHED' OR "publishedAt" IS NOT NULL)
);
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_identity_check" CHECK (
  "email" = lower(trim("email")) AND "email" <> '' AND "version" >= 1
  AND (("status" = 'BLOCKED' AND "blockedAt" IS NOT NULL AND coalesce(length(trim("blockReason")), 0) > 0)
    OR ("status" = 'ACTIVE' AND "blockedAt" IS NULL AND "blockReason" IS NULL))
);
ALTER TABLE "StoreSettings" ADD CONSTRAINT "StoreSettings_singleton_check" CHECK (
  "id" = 'store' AND "version" >= 1 AND "deliveryFlatFeePaise" >= 0
  AND "cashOnDeliveryFeePaise" >= 0 AND coalesce("freeDeliveryThresholdPaise", 0) >= 0
  AND coalesce("cashOnDeliveryLimitPaise", 0) >= 0
);
ALTER TABLE "StoreContent" ADD CONSTRAINT "StoreContent_singleton_check" CHECK ("id" = 'store' AND "version" >= 1);

INSERT INTO "StoreSettings" ("id", "updatedAt") VALUES ('store', CURRENT_TIMESTAMP);
INSERT INTO "StoreContent" ("id", "updatedAt") VALUES ('store', CURRENT_TIMESTAMP);
INSERT INTO "SearchIndexState" ("id", "synonymGroups") VALUES ('catalogue',
  '[["laddu","ladoo","laddoo"],["kanha","kanhaiya","krishna"],["poshak","vastra","dress"],
    ["murti","idol","statue","moorti"],["mukut","crown"],["singhasan","sinhasan","throne"],
    ["ashtadhatu","ashtdhatu"],["jhula","swing"],["bansuri","flute"]]'::jsonb);

-- Deferred checks see the final state of a multi-row catalogue operation, not
-- the temporary state while replacing assignments or reordering images.
CREATE FUNCTION catalogue_assert_product_ready(pid text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  -- Lock the aggregate before checking; queued checks for concurrent edits of
  -- different child rows must agree on the final parent state.
  PERFORM 1 FROM "Product" WHERE id = pid FOR NO KEY UPDATE;
  IF NOT EXISTS (SELECT 1 FROM "Product" WHERE id = pid AND status = 'PUBLISHED') THEN
    RETURN;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM "ProductCategory" pc JOIN "Category" c ON c.id = pc."categoryId"
      JOIN "ParentCategory" p ON p.id = c."parentId"
    WHERE pc."productId" = pid AND pc."isPrimary" AND c.status = 'PUBLISHED' AND p.status = 'PUBLISHED'
  ) OR NOT EXISTS (SELECT 1 FROM "ProductMedia" WHERE "productId" = pid)
    OR NOT EXISTS (SELECT 1 FROM "ProductVariant" WHERE "productId" = pid AND status = 'ACTIVE') THEN
    RAISE EXCEPTION USING ERRCODE = '23514', CONSTRAINT = 'Product_publication_ready_check',
      MESSAGE = 'Published products need a published primary category and parent, an image, and an active variant';
  END IF;
END;
$$;

CREATE FUNCTION catalogue_assert_active_inventory(vid text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM "ProductVariant" WHERE id = vid FOR NO KEY UPDATE;
  IF EXISTS (SELECT 1 FROM "ProductVariant" WHERE id = vid AND status = 'ACTIVE')
    AND NOT EXISTS (SELECT 1 FROM "Inventory" WHERE "variantId" = vid) THEN
    RAISE EXCEPTION USING ERRCODE = '23514', CONSTRAINT = 'ProductVariant_active_inventory_check',
      MESSAGE = 'An active variant needs exactly one inventory record';
  END IF;
END;
$$;

CREATE FUNCTION catalogue_check_product() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM catalogue_assert_product_ready(NEW.id);
  RETURN NULL;
END;
$$;

CREATE FUNCTION catalogue_check_product_children() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'DELETE' THEN
    PERFORM catalogue_assert_product_ready(NEW."productId");
  END IF;
  IF TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND NEW."productId" IS DISTINCT FROM OLD."productId") THEN
    PERFORM catalogue_assert_product_ready(OLD."productId");
  END IF;
  RETURN NULL;
END;
$$;

CREATE FUNCTION catalogue_check_variant_inventory() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'ProductVariant' THEN
    PERFORM catalogue_assert_active_inventory(NEW.id);
  ELSE
    PERFORM catalogue_assert_active_inventory(OLD."variantId");
  END IF;
  RETURN NULL;
END;
$$;

CREATE FUNCTION catalogue_assert_category_ready(cid text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  parent_id text;
  current_status "CatalogueStatus";
  pid text;
BEGIN
  SELECT c."parentId", c.status INTO parent_id, current_status FROM "Category" c WHERE c.id = cid;
  IF NOT FOUND THEN RETURN; END IF;
  PERFORM 1 FROM "ParentCategory" WHERE id = parent_id FOR NO KEY UPDATE;
  IF current_status = 'PUBLISHED' AND NOT EXISTS (SELECT 1 FROM "ParentCategory" WHERE id = parent_id AND status = 'PUBLISHED') THEN
    RAISE EXCEPTION USING ERRCODE = '23514', CONSTRAINT = 'Category_published_parent_check',
      MESSAGE = 'A published category needs a published parent category';
  END IF;
  FOR pid IN SELECT pc."productId" FROM "ProductCategory" pc JOIN "Product" p ON p.id = pc."productId"
    WHERE pc."categoryId" = cid AND pc."isPrimary" AND p.status = 'PUBLISHED' ORDER BY pc."productId"
  LOOP
    PERFORM catalogue_assert_product_ready(pid);
  END LOOP;
END;
$$;

CREATE FUNCTION catalogue_check_category() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM catalogue_assert_category_ready(NEW.id);
  RETURN NULL;
END;
$$;

CREATE FUNCTION catalogue_check_parent() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  cid text;
BEGIN
  FOR cid IN SELECT id FROM "Category" WHERE "parentId" = NEW.id AND status = 'PUBLISHED' ORDER BY id LOOP
    PERFORM catalogue_assert_category_ready(cid);
  END LOOP;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "Product_publication_check" AFTER INSERT OR UPDATE OF status ON "Product"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION catalogue_check_product();
CREATE CONSTRAINT TRIGGER "ProductCategory_publication_check" AFTER INSERT OR UPDATE OR DELETE ON "ProductCategory"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION catalogue_check_product_children();
CREATE CONSTRAINT TRIGGER "ProductMedia_publication_check" AFTER INSERT OR UPDATE OR DELETE ON "ProductMedia"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION catalogue_check_product_children();
CREATE CONSTRAINT TRIGGER "ProductVariant_publication_check" AFTER INSERT OR UPDATE OF status, "productId" OR DELETE ON "ProductVariant"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION catalogue_check_product_children();
CREATE CONSTRAINT TRIGGER "ProductVariant_inventory_check" AFTER INSERT OR UPDATE OF status ON "ProductVariant"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION catalogue_check_variant_inventory();
CREATE CONSTRAINT TRIGGER "Inventory_required_check" AFTER DELETE OR UPDATE OF "variantId" ON "Inventory"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION catalogue_check_variant_inventory();
CREATE CONSTRAINT TRIGGER "Category_publication_check" AFTER INSERT OR UPDATE OF status, "parentId" ON "Category"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION catalogue_check_category();
CREATE CONSTRAINT TRIGGER "ParentCategory_publication_check" AFTER UPDATE OF status ON "ParentCategory"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION catalogue_check_parent();

