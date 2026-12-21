import type { Order, OrderStatus } from "@kiranabar/types";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Badge } from "../components/Badge";
import { Field } from "../components/Field";
import { PageHeader } from "../components/PageHeader";
import { Pagination } from "../components/Pagination";
import { Table, TableBody, TableHead, Td, Th, Tr } from "../components/Table";
import { orderStatusTone } from "../lib/status-tones";
import { inputClass } from "../lib/ui";
import { usePaginatedList } from "../lib/use-paginated-list";
import { formatPhone, ORDER_STATUS_LABELS } from "./status";

const PAGE_SIZE = 20;

const STATUS_FILTERS: { value: OrderStatus | ""; label: string }[] = [
  { value: "", label: "All" },
  { value: "PLACED", label: "Placed — to confirm" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "SHIPPED", label: "Shipped" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "RETURNED", label: "Returned" },
];

/** Admin-wide order list -- every order, optionally narrowed by ?status= and/or ?userId=. */
export function OrdersListPage() {
  const [page, setPage] = useState(1);
  const [searchParams, setSearchParams] = useSearchParams();
  const userId = searchParams.get("userId") ?? "";
  const status = searchParams.get("status") ?? "";

  const { data, loading, error } = usePaginatedList<Order>("/orders", {
    page,
    pageSize: PAGE_SIZE,
    userId: userId || undefined,
    status: status || undefined,
  });

  function setFilter(key: "userId" | "status", value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next);
    setPage(1);
  }

  return (
    <>
      <PageHeader title="Orders" />

      <div className="mb-4 flex flex-wrap gap-4">
        <div className="w-56">
          <Field label="Status" htmlFor="order-status">
            <select
              id="order-status"
              value={status}
              onChange={(event) => setFilter("status", event.target.value)}
              className={inputClass}
            >
              {STATUS_FILTERS.map((filter) => (
                <option key={filter.value} value={filter.value}>
                  {filter.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="w-80">
          <Field label="Customer user ID" htmlFor="order-user-id">
            <input
              id="order-user-id"
              type="text"
              value={userId}
              onChange={(event) => setFilter("userId", event.target.value)}
              placeholder="Leave blank for every customer"
              className={inputClass}
            />
          </Field>
        </div>
      </div>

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
                <Th>Ordered</Th>
                <Th>Customer</Th>
                <Th>Status</Th>
                <Th>Payment</Th>
                <Th>Total</Th>
                <Th />
              </tr>
            </TableHead>
            <TableBody>
              {data.items.map((order) => {
                const address = order.shippingAddress;
                return (
                  <Tr key={order.id} card>
                    <Td label="Ordered">{new Date(order.createdAt).toLocaleString()}</Td>
                    <Td label="Customer">
                      <div className="flex items-center gap-2 font-medium text-gray-900">
                        {address.recipientName}
                        {order.isGuest && <Badge tone="gray">Guest</Badge>}
                      </div>
                      <div className="text-xs text-gray-500">
                        {[address.phone && formatPhone(address.phone), address.city]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </Td>
                    <Td label="Status">
                      <Badge tone={orderStatusTone(order.status)}>
                        {ORDER_STATUS_LABELS[order.status]}
                      </Badge>
                    </Td>
                    <Td label="Payment">{order.paymentStatus === "PAID" ? "Paid" : "Unpaid"}</Td>
                    <Td label="Total">
                      {order.total} {order.currency}
                    </Td>
                    <Td>
                      <Link
                        to={`/orders/${order.id}`}
                        className="text-primary hover:text-primary-dark"
                      >
                        View
                      </Link>
                    </Td>
                  </Tr>
                );
              })}
            </TableBody>
          </Table>
          {data.items.length === 0 && (
            <p className="mt-4 text-sm text-gray-500">No orders found.</p>
          )}
          <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPageChange={setPage} />
        </>
      )}
    </>
  );
}
