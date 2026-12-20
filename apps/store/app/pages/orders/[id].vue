<script setup lang="ts">
import { ApiClientError } from "@kiranabar/api-client";
import type {
  BillingAddress,
  OrderItem,
  OrderRefund,
  RefundMethod,
  ShippingAddress,
} from "@kiranabar/types";
const { whatsappUrl } = useStoreContact();

const route = useRoute();
const orderId = computed(() => String(route.params.id));
// Arriving straight from checkout (see pages/checkout.vue).
const justPlaced = computed(() => route.query.placed === "1");
// A guest's order opens only with the access token from its link.
const token = computed(() =>
  typeof route.query.token === "string" && route.query.token ? route.query.token : undefined,
);

const { getOrder, cancelOrder } = useOrders();

/** How each refund reached the customer. */
const REFUND_METHOD: Record<RefundMethod, string> = {
  BANK_TRANSFER: "by bank transfer",
  JAZZCASH: "to your JazzCash account",
  EASYPAISA: "to your Easypaisa account",
};

/** A refund's lines -> "Classic Tee × 1, Hoodie × 2". */
function returnedItems(lines: OrderRefund["items"], items: OrderItem[]): string {
  return lines
    .map((line) => {
      const item = items.find((candidate) => candidate.id === line.orderItemId);
      return `${item?.productName ?? "An item"} × ${line.quantity}`;
    })
    .join(", ");
}

// A shopper's own page (a guest's carries a private token): never in search.
useSeoMeta({ title: () => `Order ${orderReference(orderId.value)}`, robots: "noindex" });

// The order belongs to the signed-in session (or the guest's link), so it's
// fetched in the browser (server: false) -- see pages/cart.vue. A 404
// (unknown, someone else's order, or a wrong link) becomes null; a 401
// (signed out, no link) becomes "signed-out".
const { data: order, error } = useAsyncData(
  () => `order:${orderId.value}`,
  async () => {
    try {
      return await getOrder(orderId.value, token.value);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 404) {
        return null;
      }
      if (err instanceof ApiClientError && err.status === 401) {
        return "signed-out" as const;
      }
      throw err;
    }
  },
  { server: false, lazy: true },
);

const cancelling = ref(false);
const cancelled = ref(false);
const cancelError = ref<string | null>(null);

/** Customers can cancel until the order ships (the API enforces it). */
const CANCELLABLE = new Set(["PLACED", "CONFIRMED"]);
async function cancel(id: string) {
  if (!window.confirm("Cancel this order? This can't be undone.")) {
    return;
  }

  cancelling.value = true;
  cancelError.value = null;
  try {
    order.value = await cancelOrder(id, token.value);
    cancelled.value = true;
  } catch (err) {
    // The API's message is written for shoppers.
    cancelError.value = err instanceof Error ? err.message : "Couldn't cancel this order";
  } finally {
    cancelling.value = false;
  }
}

/** "+923001234567" -> "+92 300 1234567", the way people write it. */
function formatPhone(phone: string): string {
  return /^\+923\d{9}$/.test(phone)
    ? `${phone.slice(0, 3)} ${phone.slice(3, 6)} ${phone.slice(6)}`
    : phone;
}

/** The address as display lines, skipping empty optional ones. */
function addressLines(address: ShippingAddress | BillingAddress): string[] {
  return [
    address.recipientName,
    address.line1,
    address.line2,
    [`${address.city}, ${address.state}`, address.postalCode].filter(Boolean).join(" "),
    // Every new order is delivered within Pakistan; only older ones say otherwise.
    address.country === "PK" ? null : address.country,
    "phone" in address && address.phone ? formatPhone(address.phone) : null,
  ].filter((part): part is string => Boolean(part));
}
</script>

<template>
  <main class="mx-auto max-w-3xl px-4 py-8">
    <p v-if="error" role="alert" class="rounded-md bg-red-50 p-4 text-sm text-red-700">
      Sorry, we couldn't load this order. Please try again.
    </p>

    <div v-else-if="order === 'signed-out'" class="py-16 text-center">
      <h1 class="text-2xl font-bold text-gray-900">Sign in to view this order</h1>
      <NuxtLink
        :to="{ path: '/account', query: { redirect: route.path } }"
        class="mt-4 inline-block rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark"
        >Sign in</NuxtLink
      >
    </div>

    <div v-else-if="order === null" class="py-16 text-center">
      <h1 class="text-2xl font-bold text-gray-900">Order not found</h1>
      <NuxtLink to="/" class="mt-4 inline-block text-sm font-medium text-primary hover:underline">
        Back to shop
      </NuxtLink>
    </div>

    <p v-else-if="!order" class="py-16 text-center text-gray-500">Loading your order…</p>

    <div v-else>
      <h1 class="text-2xl font-bold tracking-tight text-gray-900">
        {{
          justPlaced
            ? "Thank you! Your order has been placed."
            : `Order ${orderReference(order.id)}`
        }}
      </h1>
      <p class="mt-2 text-sm text-gray-500">
        <template v-if="justPlaced">Order {{ orderReference(order.id) }} · </template>
        Placed {{ formatOrderDate(order.createdAt) }} · Status: {{ statusLabel(order.status) }}
      </p>
      <p data-payment class="mt-1 text-sm text-gray-500">
        Cash on delivery ·
        <template v-if="order.paymentStatus === 'PAID'">Paid</template>
        <template v-else
          >Pay {{ formatMoney(order.total, order.currency) }} when your order arrives</template
        >
      </p>

      <p
        v-if="order.isGuest && token"
        data-guest-link
        class="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-900"
      >
        Bookmark this page to check on your order later — it's the only way to see it without an
        account. We'll send updates to {{ order.email }}.
      </p>

      <p
        v-if="cancelled"
        role="status"
        class="mt-4 rounded-md bg-green-50 p-3 text-sm text-green-800"
      >
        Your order has been cancelled.
      </p>
      <p v-if="cancelError" role="alert" class="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-700">
        {{ cancelError }}
      </p>
      <button
        v-if="CANCELLABLE.has(order.status)"
        type="button"
        data-cancel-order
        :disabled="cancelling"
        class="mt-4 rounded-md border border-red-200 bg-white px-3 py-2 text-sm font-semibold text-red-600 shadow-sm hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
        @click="cancel(order.id)"
      >
        {{ cancelling ? "Cancelling…" : "Cancel order" }}
      </button>

      <section class="mt-8 rounded-lg border border-gray-200 bg-white p-6">
        <ul class="divide-y divide-gray-200">
          <li
            v-for="item in order.items"
            :key="`${item.productId}:${item.variantId ?? ''}`"
            data-order-line
            class="flex justify-between py-3 text-sm"
          >
            <span class="text-gray-700">
              {{ item.productName }}
              <template v-if="item.variantAttributes"
                >({{ describeVariant(item.variantAttributes) }})</template
              >
              × {{ item.quantity }}
              <span
                v-if="item.returnedQuantity > 0"
                data-returned
                class="ml-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-gray-700"
                >{{ item.returnedQuantity }} returned</span
              >
              <!-- The product page's reviews take it from here (only buyers of delivered orders can review). -->
              <NuxtLink
                v-if="order.status === 'DELIVERED'"
                :to="`/products/${item.productId}#reviews`"
                class="ml-2 font-medium whitespace-nowrap text-primary hover:text-primary-dark"
                >Write a review</NuxtLink
              >
            </span>
            <span class="font-medium text-gray-900">{{
              formatMoney(item.lineTotal, order.currency)
            }}</span>
          </li>
        </ul>
        <dl class="mt-4 space-y-2 border-t border-gray-200 pt-4 text-sm">
          <div class="flex justify-between">
            <dt class="text-gray-600">Subtotal</dt>
            <dd data-subtotal class="text-gray-900">
              {{ formatMoney(order.subtotal, order.currency) }}
            </dd>
          </div>
          <div class="flex justify-between">
            <dt class="text-gray-600">Delivery</dt>
            <dd data-shipping-fee class="text-gray-900">
              {{
                Number(order.shippingFee) === 0
                  ? "Free"
                  : formatMoney(order.shippingFee, order.currency)
              }}
            </dd>
          </div>
          <div class="flex justify-between border-t border-gray-200 pt-2">
            <dt class="font-semibold text-gray-900">Total</dt>
            <dd data-total class="text-lg font-semibold text-gray-900">
              {{ formatMoney(order.total, order.currency) }}
            </dd>
          </div>
          <div v-if="Number(order.refundedTotal) > 0" class="flex justify-between">
            <dt class="text-gray-600">Refunded</dt>
            <dd data-refunded class="font-medium text-green-700">
              −{{ formatMoney(order.refundedTotal, order.currency) }}
            </dd>
          </div>
        </dl>
      </section>

      <section
        v-if="order.refunds.length > 0"
        data-refunds
        class="mt-6 rounded-lg border border-gray-200 bg-white p-6"
      >
        <h2 class="text-sm font-semibold text-gray-900">Money back</h2>
        <ul class="mt-3 divide-y divide-gray-200">
          <li v-for="refund in order.refunds" :key="refund.id" data-refund class="py-3 text-sm">
            <p class="text-gray-900">
              <span class="font-semibold">{{ formatMoney(refund.amount, order.currency) }}</span>
              {{ REFUND_METHOD[refund.method] }} ·
              <span class="whitespace-nowrap text-gray-600">{{
                formatOrderDate(refund.createdAt)
              }}</span>
            </p>
            <p v-if="refund.reference" class="mt-1 text-gray-600">
              Transaction ID {{ refund.reference }}
            </p>
            <p v-if="refund.items.length > 0" class="mt-1 text-gray-600">
              Returned: {{ returnedItems(refund.items, order.items) }}
            </p>
          </li>
        </ul>
      </section>

      <div class="mt-6 grid gap-6 sm:grid-cols-2">
        <section class="rounded-lg border border-gray-200 bg-white p-6">
          <h2 class="text-sm font-semibold text-gray-900">Shipping to</h2>
          <address class="mt-2 text-sm text-gray-700 not-italic">
            <span
              v-for="(addressLine, index) in addressLines(order.shippingAddress)"
              :key="index"
              class="block"
              >{{ addressLine }}</span
            >
          </address>
        </section>

        <section data-billing-address class="rounded-lg border border-gray-200 bg-white p-6">
          <h2 class="text-sm font-semibold text-gray-900">Billing address</h2>
          <address v-if="order.billingAddress" class="mt-2 text-sm text-gray-700 not-italic">
            <span
              v-for="(addressLine, index) in addressLines(order.billingAddress)"
              :key="index"
              class="block"
              >{{ addressLine }}</span
            >
          </address>
          <p v-else class="mt-2 text-sm text-gray-700">Same as delivery address</p>
        </section>
      </div>

      <p class="mt-6 text-center text-sm text-gray-600">
        Questions about this order?
        <a
          :href="whatsappUrl(`Hi, I have a question about order ${orderReference(order.id)}`)"
          data-order-help
          class="font-medium text-primary hover:text-primary-dark"
          >Message us on WhatsApp</a
        >
      </p>
    </div>
  </main>
</template>
