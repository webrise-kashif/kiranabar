import type { Cart } from "@kiranabar/types";

export type AddToCartInput = {
  productId: string;
  /** Pins the line to one variant; omit for a product without variants. */
  variantId?: string;
  quantity: number;
};

/**
 * Cart calls for the storefront. Works signed in or as a guest: the API
 * identifies a guest's cart by an httpOnly cookie it sets on the first add,
 * which the browser sends back automatically (`useCredentials: true`).
 */
export function useCart() {
  const apiClient = useApiClient();
  // Units in the cart, for the header's badge; null until known. Every
  // call below returns the whole cart, so each one keeps this current.
  const count = useState<number | null>("cart-count", () => null);

  function track(cart: Cart): Cart {
    count.value = cart.items.reduce((total, item) => total + item.quantity, 0);
    return cart;
  }

  const getCart = () => apiClient.get<Cart>("/cart").then(track);

  /** Reloads the count, e.g. when signing in or out switches which cart is yours. */
  async function refreshCount(): Promise<void> {
    try {
      await getCart();
    } catch {
      count.value = null;
    }
  }

  return {
    count: readonly(count),
    refreshCount,
    getCart,
    addItem: (input: AddToCartInput) => apiClient.post<Cart>("/cart/items", input).then(track),
    // A line is addressed by product, plus `variantId` for a variant line --
    // omitting it addresses the product's plain (no-variant) line.
    updateItem: (productId: string, quantity: number, variantId?: string | null) =>
      apiClient
        .patch<Cart>(
          `/cart/items/${encodeURIComponent(productId)}`,
          { quantity },
          { query: { variantId: variantId ?? undefined } },
        )
        .then(track),
    removeItem: (productId: string, variantId?: string | null) =>
      apiClient
        .delete<Cart>(`/cart/items/${encodeURIComponent(productId)}`, {
          query: { variantId: variantId ?? undefined },
        })
        .then(track),
  };
}
