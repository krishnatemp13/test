import { Module } from "@nestjs/common";
import { ConfigModule } from "./core/config/config.module";
import { LoggerModule } from "./core/logger/logger.module";
import { PrismaModule } from "./core/prisma/prisma.module";
import { RedisModule } from "./core/redis/redis.module";
import { AuditModule } from "./audit/audit.module";
import { HealthModule } from "./health/health.module";
import { AuthModule } from "./auth/auth.module";
import { AdminsModule } from "./admins/admins.module";
import { CatalogueModule } from "./catalogue/catalogue.module";
import { InventoryModule } from "./inventory/inventory.module";
import { MediaModule } from "./media/media.module";
import { SearchModule } from "./search/search.module";
import { CustomersModule } from "./customers/customers.module";
import { SettingsModule } from "./settings/settings.module";
import { ContentModule } from "./content/content.module";

@Module({
  imports: [
    ConfigModule,
    LoggerModule,
    PrismaModule,
    RedisModule,
    AuditModule,
    HealthModule,
    AuthModule,
    AdminsModule,
    CatalogueModule,
    InventoryModule,
    MediaModule,
    SearchModule,
    CustomersModule,
    SettingsModule,
    ContentModule,
  ],
})
export class AppModule {}
