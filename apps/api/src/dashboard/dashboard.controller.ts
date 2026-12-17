import { Controller, Get } from "@nestjs/common";
import type { DashboardSummary } from "@kiranabar/types";
import { Roles } from "../auth/decorators/roles.decorator";
import { DashboardService } from "./dashboard.service";

/** Staff-only: what needs attention today, for the admin's dashboard. */
@Controller("dashboard")
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Roles("ADMIN", "SUPER_ADMIN")
  @Get()
  summary(): Promise<DashboardSummary> {
    return this.dashboard.summary(new Date());
  }
}
