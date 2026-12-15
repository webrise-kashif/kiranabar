import type { Collection, CollectionStatus } from "@kiranabar/types";
import { useState } from "react";
import { Link } from "react-router";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { Field } from "../components/Field";
import { LinkButton } from "../components/LinkButton";
import { PageHeader } from "../components/PageHeader";
import { Pagination } from "../components/Pagination";
import { Table, TableBody, TableHead, Td, Th, Tr } from "../components/Table";
import { Toast } from "../components/Toast";
import { catalogStatusTone } from "../lib/status-tones";
import { usePaginatedList } from "../lib/use-paginated-list";
import { useFlashMessage } from "../lib/use-flash-message";
import { inputClass } from "../lib/ui";
import { archiveCollection, deleteCollection } from "./api";

const STATUS_OPTIONS: CollectionStatus[] = ["DRAFT", "ACTIVE", "ARCHIVED"];
const PAGE_SIZE = 20;

export function CollectionsListPage() {
  const flashMessage = useFlashMessage();
  const [toastMessage, setToastMessage] = useState<string | null>(flashMessage);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<CollectionStatus | "">("");
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, loading, error, refetch } = usePaginatedList<Collection>("/collections", {
    page,
    pageSize: PAGE_SIZE,
    status: status || undefined,
  });

  async function handleArchive(collection: Collection): Promise<void> {
    setActionError(null);
    try {
      await archiveCollection(collection.id);
      setToastMessage(`Collection "${collection.name}" archived.`);
      refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to archive collection");
    }
  }

  async function handleDelete(collection: Collection): Promise<void> {
    if (!window.confirm(`Permanently delete "${collection.name}"? This cannot be undone.`)) {
      return;
    }

    setActionError(null);
    try {
      await deleteCollection(collection.id);
      setToastMessage(`Collection "${collection.name}" deleted.`);
      refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to delete collection");
    }
  }

  return (
    <>
      <PageHeader
        title="Collections"
        action={<LinkButton to="/collections/new">New collection</LinkButton>}
      />

      <div className="mb-4 w-48">
        <Field label="Status" htmlFor="collection-status">
          <select
            id="collection-status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as CollectionStatus | "");
              setPage(1);
            }}
            className={inputClass}
          >
            <option value="">All</option>
            {STATUS_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {toastMessage && <Toast message={toastMessage} onClose={() => setToastMessage(null)} />}
      {actionError && (
        <p role="alert" className="mb-4 text-sm text-red-600">
          {actionError}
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
                <Th>Image</Th>
                <Th>Name</Th>
                <Th>Slug</Th>
                <Th>Status</Th>
                <Th>Parent</Th>
                <Th />
              </tr>
            </TableHead>
            <TableBody>
              {data.items.map((collection) => (
                <Tr key={collection.id}>
                  <Td>
                    {collection.imageUrl ? (
                      <img
                        src={collection.imageUrl}
                        alt={collection.name}
                        className="h-12 w-12 rounded-md border border-gray-200 object-cover"
                      />
                    ) : (
                      <span className="flex h-12 w-12 items-center justify-center rounded-md border border-dashed border-gray-300 text-center text-[10px] leading-tight text-gray-400">
                        No image
                      </span>
                    )}
                  </Td>
                  <Td className="font-medium text-gray-900">
                    <Link
                      to={`/collections/${collection.id}`}
                      className="text-indigo-600 hover:text-indigo-800"
                    >
                      {collection.name}
                    </Link>
                  </Td>
                  <Td>{collection.slug}</Td>
                  <Td>
                    <Badge tone={catalogStatusTone(collection.status)}>{collection.status}</Badge>
                  </Td>
                  <Td>{collection.parentId ? "Yes" : "—"}</Td>
                  <Td>
                    <div className="flex gap-2">
                      {collection.status !== "ARCHIVED" && (
                        <Button
                          type="button"
                          variant="danger"
                          onClick={() => void handleArchive(collection)}
                        >
                          Archive
                        </Button>
                      )}
                      {collection.status === "ARCHIVED" && (
                        <Button
                          type="button"
                          variant="danger"
                          onClick={() => void handleDelete(collection)}
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  </Td>
                </Tr>
              ))}
            </TableBody>
          </Table>
          {data.items.length === 0 && (
            <p className="mt-4 text-sm text-gray-500">No collections found.</p>
          )}
          <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} />
        </>
      )}
    </>
  );
}
