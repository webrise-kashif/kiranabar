import type { EmailLogDetail } from "@kiranabar/types";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { Badge } from "../components/Badge";
import { PageHeader } from "../components/PageHeader";
import { fetchEmail } from "./api";
import { EMAIL_STATUS, kindLabel } from "./labels";

/**
 * One logged email, as it was sent. The HTML is shown in a fully sandboxed
 * frame -- no scripts, forms or navigation -- so nothing in an email can
 * reach the admin. A guest's private order link was hidden when it was
 * logged.
 */
export function EmailPreviewPage() {
  const { id } = useParams<{ id: string }>();
  const [email, setEmail] = useState<EmailLogDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    fetchEmail(id).then(
      (result) => {
        if (!cancelled) setEmail(result);
      },
      (err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Failed to load");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <>
      <Link to="/emails" className="mb-4 inline-block text-sm text-primary hover:underline">
        Back to emails
      </Link>
      {loadError && (
        <p role="alert" className="text-sm text-red-600">
          {loadError}
        </p>
      )}
      {!email && !loadError && <p className="text-sm text-gray-500">Loading…</p>}
      {email && (
        <>
          <PageHeader title={email.subject} />
          <dl className="mb-4 grid gap-x-6 gap-y-2 rounded-lg border border-gray-200 bg-white p-4 text-sm shadow-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-gray-500">To</dt>
              <dd className="break-all text-gray-900">{email.to}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">Kind</dt>
              <dd className="text-gray-900">{kindLabel(email.kind)}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">When</dt>
              <dd className="text-gray-900">{new Date(email.createdAt).toLocaleString()}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">Result</dt>
              <dd>
                <Badge tone={EMAIL_STATUS[email.status].tone}>
                  {EMAIL_STATUS[email.status].label}
                </Badge>
                {email.error && <span className="ml-2 text-red-600">{email.error}</span>}
              </dd>
            </div>
          </dl>
          <iframe
            title="Email preview"
            sandbox=""
            srcDoc={email.html}
            className="h-[70vh] w-full rounded-lg border border-gray-200 bg-white"
          />
        </>
      )}
    </>
  );
}
