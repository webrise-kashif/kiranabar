import type { UploadedImage } from "@kiranabar/types";
import { apiClient } from "./api-client";

/** Stores an image file; returns the URL to save on a product or collection. */
export function uploadImage(file: File): Promise<UploadedImage> {
  const form = new FormData();
  form.append("file", file);
  return apiClient.post<UploadedImage>("/uploads/images", form);
}
