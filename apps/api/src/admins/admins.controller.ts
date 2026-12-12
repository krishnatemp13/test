import { Controller, Get, UseGuards } from "@nestjs/common";
import { FullAdminSessionGuard } from "../auth/full-admin-session.guard";

@Controller("admin")
@UseGuards(FullAdminSessionGuard)
export class AdminsController {
  @Get("dashboard")
  dashboard() {
    return {
      phase: 1,
      status: "foundation-ready",
      cards: [
        { key: "catalogue", label: "Catalogue", value: 0 },
        { key: "orders", label: "Orders", value: 0 },
        { key: "customers", label: "Customers", value: 0 },
        { key: "lowStock", label: "Low stock", value: 0 },
      ],
    };
  }
}
