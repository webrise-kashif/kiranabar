import type { BillingAddress, CustomerOrderHistory, Order } from "@kiranabar/types";
import { useEffect, useState, type ReactNode } from "react";
import { useParams } from "react-router";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { PageHeader } from "../components/PageHeader";
import { Table, TableBody, TableHead, Td, Th, Tr } from "../components/Table";
import { orderStatusTone } from "../lib/status-tones";
import { fetchCustomerHistory, fetchOrder, updateOrderStatus } from "./api";
import { OrderEmails } from "./OrderEmails";
import { RefundsSection } from "./RefundsSection";
import {
  CUSTOMER_EMAIL_NOTES,
  formatPhone,
  ORDER_ACTIONS,
  ORDER_STATUS_LABELS,
  buyerWhatsappMessage,
  type OrderAction,
  whatsappChatUrl,
} from "./status";

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [history, setHistory] = useState<CustomerOrderHistory | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    fetchOrder(id).then(
      (result) => {
        if (!cancelled) setOrder(result);
      },
      (err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Failed to load order");
      },
    );
    // Only a hint for staff -- the order page works without it.
    fetchCustomerHistory(id).then(
      (result) => {
        if (!cancelled) setHistory(result);
      },
      () => undefined,
    );

    return () => {
      cancelled = true;
    };
  }, [id]);

  async function handleMove(action: OrderAction): Promise<void> {
    if (!id) return;
    if (action.confirm && !window.confirm(action.confirm)) return;
    setMoveError(null);
    setMoving(true);
    try {
      setOrder(await updateOrderStatus(id, action.to));
    } catch (err) {
      setMoveError(err instanceof Error ? err.message : "Failed to update order status");
    } finally {
      setMoving(false);
    }
  }

  if (loadError)
    return (
      <p role="alert" className="text-sm text-red-600">
        {loadError}
      </p>
    );
  if (!order) return <p className="text-sm text-gray-500">Loading…</p>;

  const address = order.shippingAddress;
  const money = (amount: string) => `${amount} ${order.currency}`;

  return (
    <>
      <PageHeader title={`Order ${order.id}`} />

      <section
        aria-label="Summary"
        className="mb-6 flex flex-wrap items-center gap-6 rounded-lg border border-gray-200 bg-white p-6 shadow-sm"
      >
        <SummaryItem label="Status">
          <Badge tone={orderStatusTone(order.status)}>{ORDER_STATUS_LABELS[order.status]}</Badge>
        </SummaryItem>
        <SummaryItem label="Payment">
          Cash on delivery · {order.paymentStatus === "PAID" ? "Paid" : "Unpaid"}
        </SummaryItem>
        <SummaryItem label="Subtotal">{money(order.subtotal)}</SummaryItem>
        <SummaryItem label="Delivery">{money(order.shippingFee)}</SummaryItem>
        <SummaryItem label="Total">
          <span className="font-semibold">{money(order.total)}</span>
        </SummaryItem>
        <SummaryItem label="Ordered">{new Date(order.createdAt).toLocaleString()}</SummaryItem>
        <div className="ml-auto flex flex-col items-end gap-2">
          <div className="flex flex-wrap justify-end gap-2">
            {ORDER_ACTIONS[order.status].map((action) => (
              <Button
                key={action.to}
                type="button"
                variant={action.variant}
                disabled={moving}
                onClick={() => void handleMove(action)}
              >
                {action.label}
              </Button>
            ))}
          </div>
          {CUSTOMER_EMAIL_NOTES[order.status] && (
            <p className="text-xs text-gray-500">{CUSTOMER_EMAIL_NOTES[order.status]}</p>
          )}
        </div>
      </section>
      <RefundsSection order={order} onRefunded={setOrder} />
      <OrderEmails orderId={order.id} />
      {order.autoConfirmed && (
        <p className="mb-6 rounded-md border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          Confirmed automatically — a returning customer with a clean record, so no call was made.
        </p>
      )}
      {moveError && (
        <p role="alert" className="mb-4 text-sm text-red-600">
          {moveError}
        </p>
      )}

      <section
        aria-label="Customer"
        className="mb-6 grid gap-6 rounded-lg border border-gray-200 bg-white p-6 text-sm text-gray-700 shadow-sm md:grid-cols-2"
      >
        <div>
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-gray-900">
            Customer {order.isGuest && <Badge tone="gray">Guest</Badge>}
          </h3>
          <p className="font-medium text-gray-900">{address.recipientName}</p>
          {address.phone && (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {/* The number calls; WhatsApp is the other way to confirm. */}
              <a href={`tel:${address.phone}`} className="text-primary hover:text-primary-dark">
                {formatPhone(address.phone)}
              </a>
              <a
                href={whatsappChatUrl(
                  address.phone,
                  buyerWhatsappMessage(order, address.recipientName),
                )}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`WhatsApp ${address.recipientName} on ${formatPhone(address.phone)}`}
                className="inline-flex items-center gap-1 rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700 hover:bg-green-100"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current">
                  <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .2-1.3c-.1-.1-.3-.2-.6-.3Z" />
                </svg>
                WhatsApp
              </a>
            </p>
          )}
          <p>
            <a href={`mailto:${order.email}`} className="text-primary hover:text-primary-dark">
              {order.email}
            </a>
          </p>
          {history && <HistoryNote history={history} />}
        </div>
        <div className="space-y-4">
          <div>
            <h3 className="mb-2 font-semibold text-gray-900">Deliver to</h3>
            <AddressLines address={address} />
          </div>
          <div role="group" aria-label="Billing address">
            <h3 className="mb-2 font-semibold text-gray-900">Billing address</h3>
            {order.billingAddress ? (
              <AddressLines address={order.billingAddress} withName withPhone />
            ) : (
              <p>Same as delivery address</p>
            )}
          </div>
        </div>
      </section>

      <h3 className="mb-3 text-sm font-semibold text-gray-900">Items</h3>
      <Table>
        <TableHead>
          <tr>
            <Th>Product</Th>
            <Th>SKU</Th>
            <Th>Unit price</Th>
            <Th>Qty</Th>
            <Th>Line total</Th>
          </tr>
        </TableHead>
        <TableBody>
          {order.items.map((item) => (
            <Tr key={`${item.productId}:${item.variantId ?? ""}`}>
              <Td className="font-medium text-gray-900">{item.productName}</Td>
              <Td>{item.variantSku ?? item.productSku}</Td>
              <Td>{item.unitPrice}</Td>
              <Td>{item.quantity}</Td>
              <Td>{item.lineTotal}</Td>
            </Tr>
          ))}
        </TableBody>
      </Table>
    </>
  );
}

/** An address's lines; the name is shown separately for the delivery address. */
function AddressLines({
  address,
  withName,
  withPhone,
}: {
  address: BillingAddress;
  withName?: boolean;
  withPhone?: boolean;
}) {
  return (
    <address className="not-italic">
      {withName && (
        <>
          {address.recipientName}
          <br />
        </>
      )}
      {address.line1}
      <br />
      {address.line2 && (
        <>
          {address.line2}
          <br />
        </>
      )}
      {address.city}, {address.state}
      {address.postalCode && ` ${address.postalCode}`}
      {address.country !== "PK" && (
        <>
          <br />
          {address.country}
        </>
      )}
      {withPhone && address.phone && (
        <>
          <br />
          <a href={`tel:${address.phone}`} className="text-primary hover:text-primary-dark">
            {formatPhone(address.phone)}
          </a>
        </>
      )}
    </address>
  );
}

function SummaryItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-xs font-medium tracking-wide text-gray-500 uppercase">{label}</p>
      <div className="text-sm text-gray-900">{children}</div>
    </div>
  );
}

/** Earlier orders to the same number -- a refused or cancelled one is worth a call first. */
function HistoryNote({ history }: { history: CustomerOrderHistory }) {
  if (!history.phone) return null;
  if (history.orders === 0) {
    return <p className="mt-3 text-xs text-gray-500">First order from this number.</p>;
  }
  const risky = history.returned > 0 || history.cancelled > 0;
  return (
    <p
      role="status"
      aria-label="Order history for this number"
      className={`mt-3 rounded-md p-2 text-xs ${risky ? "bg-amber-50 text-amber-900" : "bg-gray-50 text-gray-600"}`}
    >
      {history.orders} earlier {history.orders === 1 ? "order" : "orders"} from this number:{" "}
      {history.delivered} delivered, {history.returned} returned, {history.cancelled} cancelled.
      {risky && " Call to confirm before shipping."}
    </p>
  );
}
