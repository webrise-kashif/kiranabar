import type { Order, OrderTracking, PaginatedResult, PlacedOrder } from "@kiranabar/types";
import type { CheckoutInput, TrackOrderInput } from "@kiranabar/validation";

/**
 * Order calls for the shopper. Checkout works signed in or as a guest; a
 * guest's order is then reached with the access token checkout returned.
 */
export function useOrders() {
  const apiClient = useApiClient();
  const { refreshCount } = useCart();

  return {
    /** Turns the shopper's cart into an order; the API empties the cart. A guest's order carries `accessToken`. */
    placeOrder: async (input: CheckoutInput) => {
      const order = await apiClient.post<PlacedOrder>("/orders/checkout", input);
      await refreshCount();
      return order;
    },
    /** `token` opens a guest's order; without it the signed-in session is used. */
    /** "Track your order": no account needed -- the order number and its mobile number. */
    trackOrder: (input: TrackOrderInput) => apiClient.post<OrderTracking>("/orders/track", input),
    getOrder: (id: string, token?: string) =>
      apiClient.get<Order>(`/orders/${encodeURIComponent(id)}`, {
        query: token ? { token } : undefined,
      }),
    /** The shopper's own orders, newest first (the API scopes this to the caller). */
    listOrders: (page: number, pageSize = 10) =>
      apiClient.get<PaginatedResult<Order>>("/orders", { query: { page, pageSize } }),
    /** Only allowed until the order ships; the API restores the stock. */
    cancelOrder: (id: string, token?: string) =>
      apiClient.patch<Order>(`/orders/${encodeURIComponent(id)}/cancel`, undefined, {
        query: token ? { token } : undefined,
      }),
  };
}
