import type { Slide } from "@kiranabar/types";
import type { CreateSlideInput, UpdateSlideInput } from "@kiranabar/validation";
import { apiClient } from "../lib/api-client";

/** Every slide, hidden and scheduled ones included, in display order. */
export function fetchAllSlides(): Promise<Slide[]> {
  return apiClient.get<Slide[]>("/slides/all");
}

export function fetchSlide(id: string): Promise<Slide> {
  return apiClient.get<Slide>(`/slides/${id}`);
}

export function createSlide(input: CreateSlideInput): Promise<Slide> {
  return apiClient.post<Slide>("/slides", input);
}

export function updateSlide(id: string, input: UpdateSlideInput): Promise<Slide> {
  return apiClient.patch<Slide>(`/slides/${id}`, input);
}

/** `ids` lists every slide in the new display order. */
export function reorderSlides(ids: string[]): Promise<Slide[]> {
  return apiClient.put<Slide[]>("/slides/order", { ids });
}

export async function deleteSlide(id: string): Promise<void> {
  await apiClient.delete(`/slides/${id}`);
}
