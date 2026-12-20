import type { EmailLogDetail } from "@kiranabar/types";
import { apiClient } from "../lib/api-client";

/** One logged email in full, to preview. */
export function fetchEmail(id: string): Promise<EmailLogDetail> {
  return apiClient.get<EmailLogDetail>(`/emails/${id}`);
}
