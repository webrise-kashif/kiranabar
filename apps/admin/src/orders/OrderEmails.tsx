import type { EmailLogEntry, PaginatedResult } from "@kiranabar/types";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Badge } from "../components/Badge";
import { EMAIL_STATUS, kindLabel } from "../emails/labels";
import { apiClient } from "../lib/api-client";

/**
 * The emails this order sent -- to the customer and to the store -- and
 * how each went. Only a hint for staff: if it can't load, it's left out.
 */
export function OrderEmails({ orderId }: { orderId: string }) {
  const [emails, setEmails] = useState<EmailLogEntry[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiClient
      .get<PaginatedResult<EmailLogEntry>>(
        `/emails?orderId=${encodeURIComponent(orderId)}&pageSize=50`,
      )
      .then(
        (page) => {
          if (!cancelled) setEmails(page.items);
        },
        () => undefined,
      );
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  if (!emails || emails.length === 0) return null;

  return (
    <section
      aria-labelledby="order-emails-heading"
      className="mb-6 rounded-lg border border-gray-200 bg-white p-6 shadow-sm"
    >
      <h3 id="order-emails-heading" className="font-semibold text-gray-900">
        Emails
      </h3>
      <ul className="mt-3 divide-y divide-gray-100 text-sm">
        {emails.map((email) => (
          <li key={email.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
            <span className="min-w-40 font-medium text-gray-900">{kindLabel(email.kind)}</span>
            <span className="break-all text-gray-600">{email.to}</span>
            <span className="text-gray-500">{new Date(email.createdAt).toLocaleString()}</span>
            <Badge tone={EMAIL_STATUS[email.status].tone}>{EMAIL_STATUS[email.status].label}</Badge>
            {email.error && <span className="text-xs text-red-600">{email.error}</span>}
            <Link
              to={`/emails/${email.id}`}
              className="ml-auto text-primary hover:text-primary-dark"
            >
              Preview
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
