import type { AdminReview, ReviewStatus } from "@kiranabar/types";
import { useState } from "react";
import { Link } from "react-router";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { Field } from "../components/Field";
import { PageHeader } from "../components/PageHeader";
import { Pagination } from "../components/Pagination";
import { Toast } from "../components/Toast";
import { inputClass } from "../lib/ui";
import { usePaginatedList } from "../lib/use-paginated-list";
import { deleteReview, moderateReview } from "./api";

const PAGE_SIZE = 20;

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function Stars({ rating }: { rating: number }) {
  return (
    <span role="img" aria-label={`Rated ${rating} out of 5`} className="text-[#DAA522]">
      <span aria-hidden="true">
        {"★".repeat(rating)}
        <span className="text-gray-300">{"★".repeat(5 - rating)}</span>
      </span>
    </span>
  );
}

function ReviewCard({
  review,
  onChanged,
  onDeleted,
}: {
  review: AdminReview;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const [replying, setReplying] = useState(false);
  const [draft, setDraft] = useState(review.reply ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(work: () => Promise<unknown>, after: () => void): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await work();
      after();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const toggleStatus = () =>
    act(
      () =>
        moderateReview(review.id, { status: review.status === "VISIBLE" ? "HIDDEN" : "VISIBLE" }),
      onChanged,
    );

  const saveReply = (reply: string | null) =>
    act(
      () => moderateReview(review.id, { reply }),
      () => {
        setReplying(false);
        setDraft(reply ?? "");
        onChanged();
      },
    );

  const remove = () => {
    if (!window.confirm(`Delete ${review.authorName}'s review? This cannot be undone.`)) return;
    void act(() => deleteReview(review.id), onDeleted);
  };

  const replyId = `reply-${review.id}`;

  return (
    <article className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Link
            to={`/products/${review.product.id}`}
            className="font-medium text-primary hover:text-primary-dark"
          >
            {review.product.name}
          </Link>
          <Stars rating={review.rating} />
        </div>
        <Badge tone={review.status === "VISIBLE" ? "green" : "gray"}>
          {review.status === "VISIBLE" ? "Visible" : "Hidden"}
        </Badge>
      </div>

      {review.title && <h2 className="mt-3 font-semibold text-gray-900">{review.title}</h2>}
      {review.body && (
        <p className="mt-1 text-sm whitespace-pre-line text-gray-700">{review.body}</p>
      )}
      <p className="mt-2 text-xs text-gray-500">
        {review.authorName} ({review.userEmail}) · {formatDate(review.createdAt)}
      </p>

      {review.reply && !replying && (
        <div className="mt-3 rounded-md border-l-4 border-primary bg-gray-50 p-3 text-sm">
          <p className="font-medium text-gray-900">Your reply</p>
          <p className="mt-1 whitespace-pre-line text-gray-700">{review.reply}</p>
        </div>
      )}

      {replying && (
        <div className="mt-3">
          <Field label="Reply from the store" htmlFor={replyId}>
            <textarea
              id={replyId}
              rows={3}
              maxLength={1000}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              className={inputClass}
            />
          </Field>
          <div className="mt-2 flex gap-2">
            <Button
              type="button"
              size="sm"
              disabled={busy || draft.trim() === ""}
              onClick={() => void saveReply(draft)}
            >
              Save reply
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                setReplying(false);
                setDraft(review.reply ?? "");
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {error}
        </p>
      )}

      {!replying && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => void toggleStatus()}
          >
            {review.status === "VISIBLE" ? "Hide" : "Show"}
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => setReplying(true)}>
            {review.reply ? "Edit reply" : "Reply"}
          </Button>
          {review.reply && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => void saveReply(null)}
            >
              Remove reply
            </Button>
          )}
          <Button type="button" size="sm" variant="danger" disabled={busy} onClick={remove}>
            Delete
          </Button>
        </div>
      )}
    </article>
  );
}

/** Every product review: moderate (hide/show), reply publicly, or delete. */
export function ReviewsListPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<ReviewStatus | "">("");
  const [rating, setRating] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const { data, loading, error, refetch } = usePaginatedList<AdminReview>("/reviews", {
    page,
    pageSize: PAGE_SIZE,
    status: status || undefined,
    rating: rating || undefined,
  });

  return (
    <>
      <PageHeader title="Reviews" />
      <p className="mb-4 max-w-3xl text-sm text-gray-600">
        Reviews from customers who received the product. Hidden reviews don't show on the store or
        count towards a product's rating.
      </p>

      {toast && <Toast message={toast} onClose={() => setToast(null)} />}

      <div className="mb-4 flex flex-wrap gap-4">
        <div className="w-44">
          <Field label="Status" htmlFor="review-status">
            <select
              id="review-status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as ReviewStatus | "");
                setPage(1);
              }}
              className={inputClass}
            >
              <option value="">All</option>
              <option value="VISIBLE">Visible</option>
              <option value="HIDDEN">Hidden</option>
            </select>
          </Field>
        </div>
        <div className="w-44">
          <Field label="Rating" htmlFor="review-rating">
            <select
              id="review-rating"
              value={rating}
              onChange={(event) => {
                setRating(event.target.value);
                setPage(1);
              }}
              className={inputClass}
            >
              <option value="">All</option>
              {[5, 4, 3, 2, 1].map((stars) => (
                <option key={stars} value={stars}>
                  {stars} {stars === 1 ? "star" : "stars"}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </div>

      {error && (
        <p role="alert" className="mb-4 text-sm text-red-600">
          {error}
        </p>
      )}
      {loading && !data && <p className="text-sm text-gray-500">Loading…</p>}

      {data && (
        <>
          <div className="space-y-4">
            {data.items.map((review) => (
              <ReviewCard
                key={review.id}
                review={review}
                onChanged={refetch}
                onDeleted={() => {
                  setToast("Review deleted.");
                  refetch();
                }}
              />
            ))}
          </div>
          {data.items.length === 0 && (
            <p className="mt-4 text-sm text-gray-500">No reviews found.</p>
          )}
          <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} />
        </>
      )}
    </>
  );
}
