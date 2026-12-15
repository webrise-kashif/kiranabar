import type { Wishlist } from "@kiranabar/types";

/**
 * Wishlist calls for the storefront, signed in or not: like the cart, a
 * guest's wishlist is identified by an httpOnly cookie the API sets on the
 * first save, and it joins the account on sign-in.
 */
export function useWishlist() {
  const apiClient = useApiClient();

  return {
    getWishlist: () => apiClient.get<Wishlist>("/wishlist"),
    addItem: (productId: string) => apiClient.post<Wishlist>("/wishlist/items", { productId }),
    removeItem: (productId: string) =>
      apiClient.delete<Wishlist>(`/wishlist/items/${encodeURIComponent(productId)}`),
  };
}
