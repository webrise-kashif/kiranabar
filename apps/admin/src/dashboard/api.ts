import type { DashboardSummary } from "@kiranabar/types";
import { apiClient } from "../lib/api-client";

/** Staff-only: what needs attention today. */
export function fetchDashboard(): Promise<DashboardSummary> {
  return apiClient.get<DashboardSummary>("/dashboard");
}
