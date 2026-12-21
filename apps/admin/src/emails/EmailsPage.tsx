import type { EmailLogEntry, EmailStatus } from "@kiranabar/types";
import { useState } from "react";
import { Link } from "react-router";
import { Badge } from "../components/Badge";
import { Field } from "../components/Field";
import { PageHeader } from "../components/PageHeader";
import { Pagination } from "../components/Pagination";
import { Table, TableBody, TableHead, Td, Th, Tr } from "../components/Table";
import { inputClass } from "../lib/ui";
import { usePaginatedList } from "../lib/use-paginated-list";
import { EMAIL_STATUS, kindLabel } from "./labels";

const PAGE_SIZE = 20;

/**
 * Every email the store tried to send, newest first: who to, what, how it
 * went (with why, when it failed), the order it's about, and a preview.
 */
export function EmailsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<EmailStatus | "">("");
  const { data, loading, error } = usePaginatedList<EmailLogEntry>("/emails", {
    page,
    pageSize: PAGE_SIZE,
    status: status || undefined,
  });

  return (
    <>
      <PageHeader title="Emails" />
      <div className="mb-4 w-48">
        <Field label="Result" htmlFor="email-status">
          <select
            id="email-status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as EmailStatus | "");
              setPage(1);
            }}
            className={inputClass}
          >
            <option value="">All</option>
            {(Object.keys(EMAIL_STATUS) as EmailStatus[]).map((value) => (
              <option key={value} value={value}>
                {EMAIL_STATUS[value].label}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {data?.items.some((item) => item.status === "SAVED") && (
        <p className="mb-4 rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          Emails marked "Saved to file" were saved on the server for testing (EMAIL_PROVIDER=log),
          not sent to anyone. Set up SMTP to send them.
        </p>
      )}
      {data?.items.some((item) => item.status === "NOT_SENT") && (
        <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Emails marked "Not sent" didn't go out because email isn't set up (EMAIL_PROVIDER=none).
        </p>
      )}
      {error && (
        <p role="alert" className="mb-4 text-sm text-red-600">
          {error}
        </p>
      )}
      {loading && <p className="text-sm text-gray-500">Loading…</p>}

      {data && (
        <>
          <Table>
            <TableHead>
              <tr>
                <Th>When</Th>
                <Th>To</Th>
                <Th>Email</Th>
                <Th>Result</Th>
                <Th />
              </tr>
            </TableHead>
            <TableBody>
              {data.items.map((email) => (
                <Tr key={email.id}>
                  <Td className="whitespace-nowrap">
                    {new Date(email.createdAt).toLocaleString()}
                  </Td>
                  {/* These two wrap (cells don't by default), so the table fits. */}
                  <Td className="max-w-56 break-all whitespace-normal!">{email.to}</Td>
                  <Td className="min-w-64 whitespace-normal!">
                    <span className="block font-medium text-gray-900">{email.subject}</span>
                    <span className="block text-xs text-gray-500">{kindLabel(email.kind)}</span>
                  </Td>
                  <Td className="whitespace-normal!">
                    <Badge tone={EMAIL_STATUS[email.status].tone}>
                      {EMAIL_STATUS[email.status].label}
                    </Badge>
                    {email.error && (
                      <span className="mt-1 block text-xs text-red-600">{email.error}</span>
                    )}
                  </Td>
                  <Td>
                    <div className="flex gap-3 whitespace-nowrap">
                      {email.orderId && (
                        <Link
                          to={`/orders/${email.orderId}`}
                          className="text-primary hover:text-primary-dark"
                        >
                          Order
                        </Link>
                      )}
                      <Link
                        to={`/emails/${email.id}`}
                        className="text-primary hover:text-primary-dark"
                      >
                        Preview
                      </Link>
                    </div>
                  </Td>
                </Tr>
              ))}
            </TableBody>
          </Table>
          {data.items.length === 0 && <p className="mt-4 text-sm text-gray-500">No emails yet.</p>}
          <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} />
        </>
      )}
    </>
  );
}
