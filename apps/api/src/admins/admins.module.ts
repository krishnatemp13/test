import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AdminsController } from "./admins.controller";
import { AuditHistoryController } from "../audit/audit-history.controller";

@Module({
  imports: [AuthModule],
  controllers: [AdminsController, AuditHistoryController],
})
export class AdminsModule {}
