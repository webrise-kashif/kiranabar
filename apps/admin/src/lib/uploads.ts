import type { UploadedImage, UploadedVideo } from "@kiranabar/types";
import { apiClient } from "./api-client";

/** Stores an image file; returns the URL to save on a product or collection. */
export function uploadImage(file: File): Promise<UploadedImage> {
  const form = new FormData();
  form.append("file", file);
  return apiClient.post<UploadedImage>("/uploads/images", form);
}

/** Stores an MP4 or WebM video; returns the URL to save as a product's video. */
export function uploadVideo(file: File): Promise<UploadedVideo> {
  const form = new FormData();
  form.append("file", file);
  return apiClient.post<UploadedVideo>("/uploads/videos", form);
}
