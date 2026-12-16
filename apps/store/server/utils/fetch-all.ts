import type { PaginatedResult } from "@kiranabar/types";

/** The API's largest page. */
const PAGE_SIZE = 100;

/** Every item of a public API list (e.g. "/products"), walking its pages. */
export async function fetchAll<T>(apiBaseUrl: string, path: string): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; ; page++) {
    const { data } = await $fetch<{ data: PaginatedResult<T> }>(`${apiBaseUrl}${path}`, {
      query: { page, pageSize: PAGE_SIZE },
    });
    items.push(...data.items);
    if (page * PAGE_SIZE >= data.total || data.items.length === 0) return items;
  }
}
