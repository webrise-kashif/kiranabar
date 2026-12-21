<script setup lang="ts">
import type { OrderStatus, OrderTracking } from "@kiranabar/types";
import { trackOrderSchema } from "@kiranabar/validation";
const { whatsappUrl } = useStoreContact();

const route = useRoute();
const { trackOrder } = useOrders();

useSeoMeta({
  title: "Track your order",
  description: `Track your ${SITE_NAME} order with your order number and mobile number — no account needed.`,
});

type Field = "reference" | "phone";

// ?order= lets a link (e.g. from an order page) fill in the number.
const reference = ref(typeof route.query.order === "string" ? route.query.order : "");
const phone = ref("");
const fieldErrors = ref<Partial<Record<Field, string>>>({});
const searching = ref(false);
const lookupError = ref<string | null>(null);
const result = ref<OrderTracking | null>(null);

async function submit() {
  lookupError.value = null;
  const parsed = trackOrderSchema.safeParse({ reference: reference.value, phone: phone.value });
  if (!parsed.success) {
    const errors: Partial<Record<Field, string>> = {};
    for (const issue of parsed.error.issues) {
      errors[issue.path[0] as Field] ??= issue.message;
    }
    fieldErrors.value = errors;
    return;
  }
  fieldErrors.value = {};

  searching.value = true;
  result.value = null;
  try {
    result.value = await trackOrder(parsed.data);
  } catch (err) {
    // The API's message is written for shoppers ("We couldn't find...").
    lookupError.value = err instanceof Error ? err.message : "Couldn't look up that order";
  } finally {
    searching.value = false;
  }
}

/** The way an order normally goes. Cancelled and returned orders step off it. */
const STEPS: { status: OrderStatus; label: string }[] = [
  { status: "PLACED", label: "Placed" },
  { status: "CONFIRMED", label: "Confirmed" },
  { status: "SHIPPED", label: "Shipped" },
  { status: "DELIVERED", label: "Delivered" },
];

function stepState(status: OrderStatus, index: number): "done" | "current" | "upcoming" {
  const reached = STEPS.findIndex((step) => step.status === status);
  if (status === "DELIVERED" || index < reached) return "done";
  return index === reached ? "current" : "upcoming";
}

/** Where the order is, in words, and what happens next -- as the store really works. */
function headline(order: OrderTracking): { title: string; next: string } | null {
  switch (order.status) {
    case "PLACED":
      return {
        title: "We've got your order",
        next: "We'll call your mobile number to confirm it soon.",
      };
    case "CONFIRMED":
      return { title: "Confirmed and being packed", next: "We'll email you when it's on its way." };
    case "SHIPPED":
      return {
        title: `On its way to ${order.city}`,
        next: "Usually 3–5 working days from when you ordered.",
      };
    case "DELIVERED":
      return { title: "Delivered", next: "We hope you love it." };
    default:
      return null;
  }
}

// The line joining the steps, filled up to the current one (Tailwind only: no inline widths).
const LINE_FILL = ["w-0", "w-1/3", "w-2/3", "w-full"] as const;
const filledGaps = (status: OrderStatus) =>
  Math.max(
    STEPS.findIndex((step) => step.status === status),
    0,
  );

const STEP_CLASSES = {
  done: "border-primary bg-primary text-white",
  current: "border-primary bg-white text-primary ring-4 ring-primary/15",
  upcoming: "border-gray-300 bg-white text-gray-400",
} as const;

const inputState = (field: Field) =>
  fieldErrors.value[field]
    ? "border-red-400 focus:border-red-500 focus:ring-red-500"
    : "border-gray-300 focus:border-indigo-500 focus:ring-indigo-500";
</script>

<template>
  <main>
    <section
      data-track-hero
      class="bg-gradient-to-br from-primary to-primary-dark px-4 pt-14 pb-24 text-center text-white sm:pt-16"
    >
      <h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Track your order</h1>
      <p class="mx-auto mt-3 max-w-xl text-white/90">
        Enter your order number — it's on your order confirmation, like #1A2B3C4D — and the mobile
        number you ordered with. No account needed.
      </p>
    </section>

    <div class="mx-auto -mt-16 max-w-2xl space-y-6 px-4 pb-12">
      <form
        class="space-y-4 rounded-2xl bg-white p-6 shadow-lg ring-1 ring-gray-200 sm:p-8"
        novalidate
        @submit.prevent="submit"
      >
        <div class="grid gap-4 sm:grid-cols-2">
          <label class="block text-sm font-medium text-gray-700">
            Order number
            <input
              v-model="reference"
              type="text"
              autocomplete="off"
              placeholder="#1A2B3C4D"
              :aria-invalid="fieldErrors.reference ? 'true' : undefined"
              :aria-describedby="fieldErrors.reference ? 'reference-error' : undefined"
              class="mt-1 block w-full rounded-md border bg-white px-3 py-2.5 text-sm text-gray-900 uppercase shadow-sm placeholder:text-gray-400 focus:ring-1 focus:outline-none"
              :class="inputState('reference')"
            />
            <span
              v-if="fieldErrors.reference"
              id="reference-error"
              class="mt-1 block text-xs font-normal text-red-600"
              >{{ fieldErrors.reference }}</span
            >
          </label>

          <label class="block text-sm font-medium text-gray-700">
            Mobile number
            <span class="relative mt-1 block">
              <span
                id="track-phone-country-code"
                class="pointer-events-none absolute inset-y-0 left-0 flex items-center border-r border-gray-300 pr-2.5 pl-3 text-sm text-gray-500"
                >+92</span
              >
              <input
                v-model="phone"
                type="tel"
                inputmode="tel"
                autocomplete="tel-national"
                placeholder="300 1234567"
                :aria-invalid="fieldErrors.phone ? 'true' : undefined"
                :aria-describedby="
                  fieldErrors.phone
                    ? 'track-phone-country-code phone-error'
                    : 'track-phone-country-code'
                "
                class="block w-full rounded-md border bg-white py-2.5 pr-3 pl-16 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:ring-1 focus:outline-none"
                :class="inputState('phone')"
              />
            </span>
            <span
              v-if="fieldErrors.phone"
              id="phone-error"
              class="mt-1 block text-xs font-normal text-red-600"
              >{{ fieldErrors.phone }}</span
            >
          </label>
        </div>

        <p v-if="lookupError" role="alert" class="rounded-md bg-red-50 p-3 text-sm text-red-700">
          {{ lookupError }}
        </p>

        <button
          type="submit"
          :disabled="searching"
          class="w-full rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
        >
          {{ searching ? "Looking up…" : "Track order" }}
        </button>
      </form>

      <section
        v-if="result"
        data-tracking
        aria-live="polite"
        class="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-200 sm:p-8"
      >
        <h2 class="text-xl font-semibold text-gray-900">Order {{ result.reference }}</h2>
        <p class="mt-1 text-sm text-gray-500">
          Placed {{ formatOrderDate(result.createdAt) }} · Delivering to {{ result.city }}
        </p>

        <p
          v-if="result.status === 'CANCELLED'"
          class="mt-6 rounded-md bg-gray-50 p-4 text-sm text-gray-700"
        >
          This order was cancelled.
        </p>
        <p
          v-else-if="result.status === 'RETURNED'"
          class="mt-6 rounded-md bg-gray-50 p-4 text-sm text-gray-700"
        >
          This order was returned to us.
        </p>
        <template v-else>
          <div data-status-headline class="mt-6 rounded-xl bg-primary/5 p-4">
            <p class="text-lg font-semibold text-gray-900">{{ headline(result)?.title }}</p>
            <p class="mt-1 text-sm text-gray-600">{{ headline(result)?.next }}</p>
          </div>

          <div class="relative mt-8">
            <!-- The line joining the steps, from the first circle's centre to the last's. -->
            <div
              aria-hidden="true"
              class="absolute top-4 right-[12.5%] left-[12.5%] h-0.5 -translate-y-1/2 bg-gray-200"
            >
              <div
                data-progress-line
                :data-filled="filledGaps(result.status)"
                class="h-full bg-primary transition-all"
                :class="LINE_FILL[filledGaps(result.status)]"
              />
            </div>
            <ol data-progress class="relative grid grid-cols-4 gap-2 text-center text-xs">
              <li
                v-for="(step, index) in STEPS"
                :key="step.status"
                :data-state="stepState(result.status, index)"
                class="flex flex-col items-center gap-2"
                :class="
                  stepState(result.status, index) === 'upcoming' ? 'text-gray-400' : 'text-gray-900'
                "
              >
                <span
                  aria-hidden="true"
                  class="flex h-8 w-8 items-center justify-center rounded-full border-2 font-semibold"
                  :class="STEP_CLASSES[stepState(result.status, index)]"
                  >{{ stepState(result.status, index) === "done" ? "✓" : index + 1 }}</span
                >
                <span data-step-label class="font-medium">{{ step.label }}</span>
              </li>
            </ol>
          </div>
        </template>

        <ul class="mt-8 divide-y divide-gray-100 border-t border-gray-200 text-sm">
          <li
            v-for="(item, index) in result.items"
            :key="index"
            data-tracking-item
            class="py-2 text-gray-700"
          >
            {{ item.productName
            }}<template v-if="item.variantAttributes">
              ({{ describeVariant(item.variantAttributes) }})</template
            >
            × {{ item.quantity }}
          </li>
        </ul>
        <div class="flex justify-between border-t border-gray-200 pt-3 text-sm">
          <span class="font-semibold text-gray-900">Total</span>
          <span data-total class="font-semibold text-gray-900">{{
            formatMoney(result.total, result.currency)
          }}</span>
        </div>
        <div
          v-if="Number(result.refundedTotal) > 0"
          data-refunded
          class="mt-1 flex justify-between text-sm"
        >
          <span class="text-gray-600">Refunded</span>
          <span class="font-medium text-green-700"
            >−{{ formatMoney(result.refundedTotal, result.currency) }}</span
          >
        </div>
        <p class="mt-2 text-sm text-gray-500">
          Cash on delivery ·
          <template v-if="result.paymentStatus === 'PAID'">Paid</template>
          <template v-else
            >Pay {{ formatMoney(result.total, result.currency) }} when it arrives</template
          >
        </p>

        <p class="mt-6 text-center text-sm text-gray-600">
          Questions about this order?
          <a
            :href="whatsappUrl(`Hi, I have a question about order ${result.reference}`)"
            data-order-help
            class="font-medium text-primary hover:text-primary-dark"
            >Message us on WhatsApp</a
          >
        </p>
      </section>

      <section
        v-else
        data-find-number
        class="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-200 sm:p-8"
      >
        <h2 class="text-lg font-semibold text-gray-900">Where's my order number?</h2>
        <ul class="mt-4 grid gap-4 sm:grid-cols-3">
          <li class="flex gap-3 sm:flex-col">
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
            >
              <BenefitIcon name="email" class="h-5 w-5" />
            </span>
            <div>
              <h3 class="text-sm font-semibold text-gray-900">In your confirmation email</h3>
              <p class="mt-1 text-sm text-gray-600">
                Its subject reads “We've received your order #1A2B3C4D”.
              </p>
            </div>
          </li>
          <li class="flex gap-3 sm:flex-col">
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
            >
              <BenefitIcon name="track" class="h-5 w-5" />
            </span>
            <div>
              <h3 class="text-sm font-semibold text-gray-900">In My orders</h3>
              <p class="mt-1 text-sm text-gray-600">
                Ordered with an account? Every order is in
                <NuxtLink to="/orders" class="font-medium text-primary hover:underline"
                  >My orders</NuxtLink
                >.
              </p>
            </div>
          </li>
          <li class="flex gap-3 sm:flex-col">
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
            >
              <BenefitIcon name="chat" class="h-5 w-5" />
            </span>
            <div>
              <h3 class="text-sm font-semibold text-gray-900">Can't find it?</h3>
              <p class="mt-1 text-sm text-gray-600">
                We'll look it up for you —
                <a
                  :href="whatsappUrl()"
                  target="_blank"
                  rel="noopener"
                  class="font-medium text-primary hover:underline"
                  >Ask us on WhatsApp</a
                >.
              </p>
            </div>
          </li>
        </ul>
      </section>
    </div>
  </main>
</template>
