import { Module } from "@nestjs/common";
import { AdminAuthController } from "./admin-auth.controller";
import { AdminAuthService } from "./admin-auth.service";
import { AdminSessionGuard } from "./admin-session.guard";
import { FullAdminSessionGuard } from "./full-admin-session.guard";
import { LoginLimiterService } from "./login-limiter.service";
import { SessionService } from "./session.service";

@Module({
  controllers: [AdminAuthController],
  providers: [
    AdminAuthService,
    AdminSessionGuard,
    FullAdminSessionGuard,
    LoginLimiterService,
    SessionService,
  ],
  exports: [AdminSessionGuard, FullAdminSessionGuard, SessionService],
})
export class AuthModule {}
