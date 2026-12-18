import type { DashboardSummary } from "@kiranabar/types";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { fetchDashboard } from "./api";

const SECTIONS = [
  {
    to: "/products",
    label: "Products",
    description: "Manage catalog products, images, and stock.",
  },
  { to: "/collections", label: "Collections", description: "Organize the catalog hierarchy." },
  { to: "/orders", label: "Orders", description: "View orders and update fulfillment status." },
  { to: "/users", label: "Users", description: "View customers and manage staff roles." },
];

/** Each count, the list it opens, and what it means. */
function todoCards(summary: DashboardSummary) {
  return [
    {
      count: summary.orders.toConfirm,
      label: "To confirm",
      hint: "Placed — call to confirm",
      to: "/orders?status=PLACED",
    },
    {
      count: summary.orders.toShip,
      label: "To ship",
      hint: "Confirmed, not sent yet",
      to: "/orders?status=CONFIRMED",
    },
    {
      count: summary.orders.outForDelivery,
      label: "Out for delivery",
      hint: "With the courier",
      to: "/orders?status=SHIPPED",
    },
    {
      count: summary.reviews.lastSevenDays,
      label: "New reviews this week",
      hint: "Read, hide or show them",
      to: "/reviews",
    },
  ];
}

/**
 * Landing page after login: what needs attention today -- orders waiting
 * at each step, new reviews, and what's running low -- then the sections.
 * The sections show even if the summary can't load.
 */
export function DashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchDashboard().then(
      (result) => {
        if (!cancelled) setSummary(result);
      },
      (err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Failed to load");
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <h2 className="mb-6 text-xl font-semibold text-gray-900">Dashboard</h2>

      {loadError && (
        <p role="alert" className="mb-6 text-sm text-red-600">
          {loadError}
        </p>
      )}
      {!summary && !loadError && <p className="mb-6 text-sm text-gray-500">Loading…</p>}

      {summary && (
        <div className="mb-8 grid gap-6 lg:grid-cols-3">
          <section aria-labelledby="todo-heading" className="lg:col-span-2">
            <h3
              id="todo-heading"
              className="mb-3 text-sm font-semibold tracking-wider text-gray-500 uppercase"
            >
              Needs attention
            </h3>
            <div className="grid grid-cols-2 gap-4">
              {todoCards(summary).map((card) => (
                <Link
                  key={card.to}
                  to={card.to}
                  className={`rounded-lg border bg-white p-5 shadow-sm transition-shadow hover:shadow-md ${
                    card.count > 0 ? "border-primary/40" : "border-gray-200"
                  }`}
                >
                  <span
                    className={`block text-3xl font-bold ${card.count > 0 ? "text-primary" : "text-gray-400"}`}
                  >
                    {card.count}
                  </span>
                  <span className="mt-1 block text-sm font-semibold text-gray-900">
                    {card.label}
                  </span>
                  <span className="block text-xs text-gray-500">{card.hint}</span>
                </Link>
              ))}
            </div>
          </section>

          <section
            aria-labelledby="low-stock-heading"
            className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm"
          >
            <h3 id="low-stock-heading" className="text-sm font-semibold text-gray-900">
              Running low
            </h3>
            <p className="text-xs text-gray-500">
              On sale with {summary.lowStock.threshold} or fewer left
            </p>
            {summary.lowStock.items.length === 0 ? (
              <p className="mt-4 text-sm text-gray-600">Nothing is running low.</p>
            ) : (
              <ul className="mt-3 divide-y divide-gray-100">
                {summary.lowStock.items.map((item) => (
                  <li key={item.sku} className="py-2">
                    <Link
                      to={`/products/${item.productId}`}
                      title={
                        item.variant ? `${item.productName} — ${item.variant}` : item.productName
                      }
                      className="flex items-center justify-between gap-3 text-sm hover:text-primary"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-gray-900">
                          {item.productName}
                        </span>
                        {item.variant && (
                          <span className="block truncate text-xs text-gray-500">
                            {item.variant}
                          </span>
                        )}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                          item.quantityAvailable === 0
                            ? "bg-red-50 text-red-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {item.quantityAvailable === 0
                          ? "Sold out"
                          : `${item.quantityAvailable} left`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {summary.lowStock.count > summary.lowStock.items.length && (
              <p className="mt-2 text-xs text-gray-500">
                And {summary.lowStock.count - summary.lowStock.items.length} more running low.
              </p>
            )}
            {summary.lowStock.count > 0 && (
              <Link
                to="/products?stock=low"
                className="mt-3 inline-block text-xs font-semibold text-primary hover:underline"
              >
                See all running low
              </Link>
            )}
          </section>
        </div>
      )}

      <h3 className="mb-3 text-sm font-semibold tracking-wider text-gray-500 uppercase">Go to</h3>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {SECTIONS.map((section) => (
          <Link
            key={section.to}
            to={section.to}
            className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
          >
            <h4 className="text-sm font-semibold text-gray-900">{section.label}</h4>
            <p className="mt-1 text-sm text-gray-500">{section.description}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
