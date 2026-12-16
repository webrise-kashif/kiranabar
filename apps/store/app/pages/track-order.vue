<script setup lang="ts">
import type { OrderStatus, OrderTracking } from "@kiranabar/types";
import { trackOrderSchema } from "@kiranabar/validation";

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
  <main class="mx-auto max-w-2xl px-4 py-10">
    <h1 class="text-3xl font-bold tracking-tight text-gray-900">Track your order</h1>
    <p class="mt-2 text-gray-600">
      Enter your order number — it's on your order confirmation, like #1A2B3C4D — and the mobile
      number you ordered with. No account needed.
    </p>

    <form
      class="mt-6 space-y-4 rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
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
      class="mt-6 rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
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
      <ol v-else data-progress class="mt-6 grid grid-cols-4 gap-2 text-center text-xs">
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

      <ul class="mt-6 divide-y divide-gray-100 border-t border-gray-200 text-sm">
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
  </main>
</template>
