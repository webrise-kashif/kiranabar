import type { CheckoutSettings } from "@kiranabar/types";
import type { CheckoutSettingsInput } from "@kiranabar/validation";
import { apiClient } from "../lib/api-client";

export function fetchCheckoutSettings(): Promise<CheckoutSettings> {
  return apiClient.get<CheckoutSettings>("/settings/checkout");
}

export function saveCheckoutSettings(input: CheckoutSettingsInput): Promise<CheckoutSettings> {
  return apiClient.put<CheckoutSettings>("/settings/checkout", input);
}
