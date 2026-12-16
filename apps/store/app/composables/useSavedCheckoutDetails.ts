/**
 * A guest's contact and delivery details, remembered in this browser only
 * ("Save this information for next time" at checkout). Nothing goes to the
 * API: a guest has no account to keep it in, and the future mobile app
 * would keep its own copy on the device the same way.
 *
 * Storage can be missing or blocked (private browsing, strict settings), so
 * every access is guarded -- checkout must work either way.
 */
type Details = Partial<
  Record<
    "email" | "recipientName" | "phone" | "line1" | "line2" | "city" | "state" | "postalCode",
    string
  >
>;

/** The email and delivery address, plus a billing address when it was different. */
export type SavedCheckoutDetails = Details & { billing?: Details };

/** Keeps only string fields; anything else stored there is ignored. */
function strings(value: object): Details {
  return Object.fromEntries(
    Object.entries(value).filter(([, field]) => typeof field === "string"),
  ) as Details;
}

const KEY = "kiranabar:checkout-details";

export function useSavedCheckoutDetails() {
  return {
    /** The saved details, or null when there are none (or they can't be read). */
    load(): SavedCheckoutDetails | null {
      try {
        const raw = localStorage.getItem(KEY);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
        const { billing } = parsed as { billing?: unknown };
        return {
          ...strings(parsed),
          ...(billing && typeof billing === "object" && !Array.isArray(billing)
            ? { billing: strings(billing) }
            : {}),
        };
      } catch {
        return null;
      }
    },
    save(details: SavedCheckoutDetails): void {
      try {
        localStorage.setItem(KEY, JSON.stringify(details));
      } catch {
        // Storage is unavailable; the order itself is unaffected.
      }
    },
    forget(): void {
      try {
        localStorage.removeItem(KEY);
      } catch {
        // As above.
      }
    },
  };
}
