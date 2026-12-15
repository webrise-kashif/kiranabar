import type { Collection } from "@kiranabar/types";
import type { CreateCollectionInput, UpdateCollectionInput } from "@kiranabar/validation";
import { apiClient } from "../lib/api-client";

export function fetchCollection(id: string): Promise<Collection> {
  return apiClient.get<Collection>(`/collections/${id}`);
}

export function createCollection(input: CreateCollectionInput): Promise<Collection> {
  return apiClient.post<Collection>("/collections", input);
}

export function updateCollection(id: string, input: UpdateCollectionInput): Promise<Collection> {
  return apiClient.patch<Collection>(`/collections/${id}`, input);
}

/** Soft delete -- sets status to ARCHIVED. See docs/database.md. */
export function archiveCollection(id: string): Promise<Collection> {
  return apiClient.delete<Collection>(`/collections/${id}`);
}

/** Hard delete -- only allowed once the collection is already ARCHIVED. See docs/architecture.md. */
export async function deleteCollection(id: string): Promise<void> {
  await apiClient.delete(`/collections/${id}/permanent`);
}
