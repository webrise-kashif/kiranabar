import { ApiClientError } from "@kiranabar/api-client";
import type { Collection, PaginatedResult, Product, ProductDetail } from "@kiranabar/types";

export type CatalogQuery = {
  page?: number;
  pageSize?: number;
  search?: string;
  collectionId?: string;
  onSale?: boolean;
  newArrivals?: boolean;
};

/**
 * Read-only catalog calls for the storefront. The API already limits an
 * anonymous or CUSTOMER caller to ACTIVE products and collections, so
 * nothing here filters by status.
 */
export function useCatalog() {
  const apiClient = useApiClient();

  return {
    fetchProducts: (query: CatalogQuery) =>
      apiClient.get<PaginatedResult<Product>>("/products", { query }),
    /** `null` when there's no such (visible) product -- the API answers 404. */
    fetchProduct: async (slug: string): Promise<ProductDetail | null> => {
      try {
        return await apiClient.get<ProductDetail>(`/products/${encodeURIComponent(slug)}`);
      } catch (error) {
        if (error instanceof ApiClientError && error.status === 404) {
          return null;
        }
        throw error;
      }
    },
    /** `null` when there's no such (visible) collection -- the API answers 404. */
    fetchCollection: async (slug: string): Promise<Collection | null> => {
      try {
        return await apiClient.get<Collection>(`/collections/${encodeURIComponent(slug)}`);
      } catch (error) {
        if (error instanceof ApiClientError && error.status === 404) {
          return null;
        }
        throw error;
      }
    },
    // 100 is the API's pageSize maximum -- enough for a filter dropdown.
    fetchCollections: () =>
      apiClient.get<PaginatedResult<Collection>>("/collections", { query: { pageSize: 100 } }),
  };
}
