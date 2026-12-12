import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import type { Request } from "express";
import { AdminSessionGuard } from "./admin-session.guard";

@Injectable()
export class FullAdminSessionGuard implements CanActivate {
  constructor(private readonly base: AdminSessionGuard) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    await this.base.canActivate(context);
    const req = context.switchToHttp().getRequest<Request>();
    if (req.adminSession?.setupOnly === true) {
      throw new ForbiddenException({
        code: "TOTP_SETUP_REQUIRED",
        message: "Complete two-factor authentication setup first.",
      });
    }
    return true;
  }
}
