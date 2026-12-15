import type { Slide } from "@kiranabar/types";

/** The home page slideshow: only slides that are switched on and within their dates. */
export function useSlides() {
  const apiClient = useApiClient();

  return {
    fetchSlides: () => apiClient.get<Slide[]>("/slides"),
  };
}
