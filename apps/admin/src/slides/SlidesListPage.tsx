import type { Slide } from "@kiranabar/types";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { Badge, type BadgeTone } from "../components/Badge";
import { Button } from "../components/Button";
import { LinkButton } from "../components/LinkButton";
import { PageHeader } from "../components/PageHeader";
import { Table, TableBody, TableHead, Td, Th, Tr } from "../components/Table";
import { Thumbnail } from "../components/Thumbnail";
import { Toast } from "../components/Toast";
import { useFlashMessage } from "../lib/use-flash-message";
import { deleteSlide, fetchAllSlides, reorderSlides } from "./api";

type SlideStatus = "Live" | "Hidden" | "Scheduled" | "Ended";

const STATUS_TONES: Record<SlideStatus, BadgeTone> = {
  Live: "green",
  Hidden: "gray",
  Scheduled: "blue",
  Ended: "red",
};

/** Whether shoppers see the slide right now, and if not, why not. */
function slideStatus(slide: Slide, now: Date): SlideStatus {
  if (!slide.isActive) return "Hidden";
  if (slide.startsAt && new Date(slide.startsAt) > now) return "Scheduled";
  if (slide.endsAt && new Date(slide.endsAt) <= now) return "Ended";
  return "Live";
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

function schedule(slide: Slide): string {
  if (slide.startsAt && slide.endsAt) {
    return `${formatDate(slide.startsAt)} – ${formatDate(slide.endsAt)}`;
  }
  if (slide.startsAt) return `From ${formatDate(slide.startsAt)}`;
  if (slide.endsAt) return `Until ${formatDate(slide.endsAt)}`;
  return "Always";
}

const slideName = (slide: Slide, index: number) =>
  slide.heading ?? `Slide ${index + 1} (no heading)`;

export function SlidesListPage() {
  const flashMessage = useFlashMessage();
  const [toastMessage, setToastMessage] = useState<string | null>(flashMessage);
  const [slides, setSlides] = useState<Slide[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetchAllSlides().then(setSlides, (err: unknown) =>
      setError(err instanceof Error ? err.message : "Failed to load slides"),
    );
  }, []);

  useEffect(load, [load]);

  async function move(index: number, by: -1 | 1): Promise<void> {
    if (!slides) return;
    const ids = slides.map((slide) => slide.id);
    [ids[index], ids[index + by]] = [ids[index + by]!, ids[index]!];

    setError(null);
    setBusy(true);
    try {
      setSlides(await reorderSlides(ids));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reorder slides");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(slide: Slide, name: string): Promise<void> {
    if (!window.confirm(`Delete the slide "${name}"? This cannot be undone.`)) {
      return;
    }

    setError(null);
    try {
      await deleteSlide(slide.id);
      setToastMessage("Slide deleted.");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete slide");
    }
  }

  const now = new Date();

  return (
    <>
      <PageHeader title="Slideshow" action={<LinkButton to="/slides/new">New slide</LinkButton>} />
      <p className="mb-4 max-w-3xl text-sm text-gray-600">
        The slides at the top of the store's home page, in this order. Shoppers see only live
        slides: switched on, and within their dates.
      </p>

      {toastMessage && <Toast message={toastMessage} onClose={() => setToastMessage(null)} />}
      {error && (
        <p role="alert" className="mb-4 text-sm text-red-600">
          {error}
        </p>
      )}
      {!slides && !error && <p className="text-sm text-gray-500">Loading…</p>}

      {slides && slides.length === 0 && (
        <p className="text-sm text-gray-500">
          No slides yet. The store shows its standard banner until you add one.
        </p>
      )}

      {slides && slides.length > 0 && (
        <Table>
          <TableHead>
            <tr>
              <Th>Image</Th>
              <Th>Heading</Th>
              <Th>Status</Th>
              <Th>Schedule</Th>
              <Th>Order</Th>
              <Th />
            </tr>
          </TableHead>
          <TableBody>
            {slides.map((slide, index) => {
              const name = slideName(slide, index);
              const status = slideStatus(slide, now);
              return (
                <Tr key={slide.id}>
                  <Td>
                    <Thumbnail src={slide.imageUrl} alt={name} />
                  </Td>
                  <Td className="font-medium text-gray-900">
                    <Link
                      to={`/slides/${slide.id}`}
                      className="text-primary hover:text-primary-dark"
                    >
                      {name}
                    </Link>
                  </Td>
                  <Td>
                    <Badge tone={STATUS_TONES[status]}>{status}</Badge>
                  </Td>
                  <Td>{schedule(slide)}</Td>
                  <Td>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        aria-label={`Move ${name} up`}
                        disabled={busy || index === 0}
                        onClick={() => void move(index, -1)}
                      >
                        ↑
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        aria-label={`Move ${name} down`}
                        disabled={busy || index === slides.length - 1}
                        onClick={() => void move(index, 1)}
                      >
                        ↓
                      </Button>
                    </div>
                  </Td>
                  <Td>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => void handleDelete(slide, name)}
                    >
                      Delete
                    </Button>
                  </Td>
                </Tr>
              );
            })}
          </TableBody>
        </Table>
      )}
    </>
  );
}
