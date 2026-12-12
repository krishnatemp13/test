import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { AuthModule } from "../auth/auth.module";
import { CustomersController } from "./customers.controller";
import { CustomersService } from "./customers.service";
import { WholesaleController } from "./wholesale.controller";

@Module({
  imports: [AuthModule, AuditModule],
  controllers: [CustomersController, WholesaleController],
  providers: [CustomersService],
})
export class CustomersModule {}
