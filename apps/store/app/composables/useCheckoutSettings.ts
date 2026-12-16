import type { CheckoutSettings } from "@kiranabar/types";

/** The store's delivery and payment settings -- public, the same for every shopper. */
export function useCheckoutSettings() {
  const apiClient = useApiClient();
  return {
    getCheckoutSettings: () => apiClient.get<CheckoutSettings>("/settings/checkout"),
  };
}
