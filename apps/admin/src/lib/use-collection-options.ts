import type { Collection, PaginatedResult } from "@kiranabar/types";
import { useEffect, useState } from "react";
import { apiClient } from "./api-client";

/** Small, flat option list for a collection <select> -- shared by the product and collection forms. */
export function useCollectionOptions(): { options: Collection[]; loading: boolean } {
  const [options, setOptions] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    apiClient
      .get<PaginatedResult<Collection>>("/collections", { query: { pageSize: 100 } })
      .then((result) => {
        if (!cancelled) setOptions(result.items);
      })
      .catch(() => {
        if (!cancelled) setOptions([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { options, loading };
}
