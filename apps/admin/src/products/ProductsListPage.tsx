import type { Product, ProductStatus } from "@kiranabar/types";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { Field } from "../components/Field";
import { LinkButton } from "../components/LinkButton";
import { PageHeader } from "../components/PageHeader";
import { Pagination } from "../components/Pagination";
import { Table, TableBody, TableHead, Td, Th, Tr } from "../components/Table";
import { Thumbnail } from "../components/Thumbnail";
import { Toast } from "../components/Toast";
import { usePaginatedList } from "../lib/use-paginated-list";
import { useFlashMessage } from "../lib/use-flash-message";
import { inputClass } from "../lib/ui";
import { catalogStatusTone } from "../lib/status-tones";
import { archiveProduct, deleteProduct } from "./api";

const STATUS_OPTIONS: ProductStatus[] = ["DRAFT", "ACTIVE", "ARCHIVED"];
const PAGE_SIZE = 20;

/** The product's lead photo: the general gallery's primary, else its first, else any photo. */
function primaryImage(product: Product) {
  const general = product.images.filter((image) => image.variantId === null);
  return general.find((image) => image.isPrimary) ?? general[0] ?? product.images[0];
}

export function ProductsListPage() {
  const flashMessage = useFlashMessage();
  const [toastMessage, setToastMessage] = useState<string | null>(flashMessage);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ProductStatus | "">("");
  // ?stock=low opens it already narrowed (e.g. from the low-stock email).
  const [searchParams] = useSearchParams();
  const [stock, setStock] = useState<"" | "low">(searchParams.get("stock") === "low" ? "low" : "");
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, loading, error, refetch } = usePaginatedList<Product>("/products", {
    page,
    pageSize: PAGE_SIZE,
    search: search || undefined,
    status: status || undefined,
    stock: stock || undefined,
  });

  async function handleArchive(product: Product): Promise<void> {
    setActionError(null);
    try {
      await archiveProduct(product.id);
      setToastMessage(`Product "${product.name}" archived.`);
      refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to archive product");
    }
  }

  async function handleDelete(product: Product): Promise<void> {
    if (!window.confirm(`Permanently delete "${product.name}"? This cannot be undone.`)) {
      return;
    }

    setActionError(null);
    try {
      await deleteProduct(product.id);
      setToastMessage(`Product "${product.name}" deleted.`);
      refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to delete product");
    }
  }

  return (
    <>
      <PageHeader
        title="Products"
        action={<LinkButton to="/products/new">New product</LinkButton>}
      />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
        }}
        className="mb-4 flex flex-wrap items-end gap-4"
      >
        <div className="w-64">
          <Field label="Search" htmlFor="product-search">
            <input
              id="product-search"
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              className={inputClass}
            />
          </Field>
        </div>
        <div className="w-48">
          <Field label="Status" htmlFor="product-status">
            <select
              id="product-status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as ProductStatus | "");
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
        <div className="w-48">
          <Field label="Stock" htmlFor="product-stock">
            <select
              id="product-stock"
              value={stock}
              onChange={(event) => {
                setStock(event.target.value as "" | "low");
                setPage(1);
              }}
              className={inputClass}
            >
              <option value="">All</option>
              <option value="low">Running low</option>
            </select>
          </Field>
        </div>
      </form>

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
          <Table cards>
            <TableHead>
              <tr>
                <Th>Image</Th>
                <Th>Name</Th>
                <Th>Price</Th>
                <Th>Status</Th>
                <Th>Stock</Th>
                <Th />
              </tr>
            </TableHead>
            <TableBody>
              {data.items.map((product) => (
                <Tr key={product.id} card>
                  <Td>
                    <Thumbnail src={primaryImage(product)?.url} alt={product.name} />
                  </Td>
                  <Td className="font-medium text-gray-900">
                    <Link
                      to={`/products/${product.id}`}
                      className="text-primary hover:text-primary-dark"
                    >
                      {product.name}
                    </Link>
                  </Td>
                  <Td label="Price">{product.salePrice ?? product.price}</Td>
                  <Td label="Status">
                    <Badge tone={catalogStatusTone(product.status)}>{product.status}</Badge>
                  </Td>
                  <Td label="Stock">
                    <StockCell product={product} />
                  </Td>
                  <Td>
                    <div className="flex gap-2">
                      {product.status !== "ARCHIVED" && (
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => void handleArchive(product)}
                        >
                          Archive
                        </Button>
                      )}
                      {product.status === "ARCHIVED" && (
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => void handleDelete(product)}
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
            <p className="mt-4 text-sm text-gray-500">No products found.</p>
          )}
          <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} />
        </>
      )}
    </>
  );
}

/**
 * Stock on sale, as the API counts it (a product with variants by its
 * variants), flagged against the low-stock level in the settings.
 */
function StockCell({ product }: { product: Product }) {
  if (!product.stock) return <>{product.inventory?.quantityAvailable ?? "—"}</>;
  const { available, level } = product.stock;
  return (
    <span className="flex items-center gap-2">
      {available}
      {level === "LOW" && <Badge tone="amber">Low stock</Badge>}
      {level === "OUT" && <Badge tone="red">Sold out</Badge>}
    </span>
  );
}
