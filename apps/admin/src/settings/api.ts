import type {
  CheckoutSettings,
  EmailKind,
  EmailWordingSetting,
  StoreContact,
} from "@kiranabar/types";
import type {
  CheckoutSettingsInput,
  EmailWordingInput,
  StoreContactInput,
} from "@kiranabar/validation";
import { apiClient } from "../lib/api-client";

export function fetchCheckoutSettings(): Promise<CheckoutSettings> {
  return apiClient.get<CheckoutSettings>("/settings/checkout");
}

export function saveCheckoutSettings(input: CheckoutSettingsInput): Promise<CheckoutSettings> {
  return apiClient.put<CheckoutSettings>("/settings/checkout", input);
}

export function fetchEmailWording(): Promise<EmailWordingSetting[]> {
  return apiClient.get<EmailWordingSetting[]>("/settings/emails");
}

export function saveEmailWording(
  kind: EmailKind,
  input: EmailWordingInput,
): Promise<EmailWordingSetting> {
  return apiClient.put<EmailWordingSetting>(`/settings/emails/${kind}`, input);
}

/** Back to the default wording. */
export function resetEmailWording(kind: EmailKind): Promise<EmailWordingSetting> {
  return apiClient.delete<EmailWordingSetting>(`/settings/emails/${kind}`);
}

export function fetchStoreContact(): Promise<StoreContact> {
  return apiClient.get<StoreContact>("/settings/contact");
}

export function saveStoreContact(input: StoreContactInput): Promise<StoreContact> {
  return apiClient.put<StoreContact>("/settings/contact", input);
}
