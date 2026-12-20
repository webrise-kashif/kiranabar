<script setup lang="ts">
import { STORE_CURRENCY } from "@kiranabar/validation";
const { contact: storeContact, whatsappUrl } = useStoreContact();

const { getCheckoutSettings } = useCheckoutSettings();

// Public and the same for everyone, so rendered on the server: the page's
// prices are always the ones checkout charges. A failed load just leaves
// the charges out -- the rest of the page still explains delivery.
const { data: settings } = await useAsyncData("shipping-settings", () =>
  getCheckoutSettings().catch(() => null),
);

const money = (amount: string) => formatMoney(amount, STORE_CURRENCY);

// The three things most shoppers want to know, before the details.
const glance = computed(() => [
  {
    icon: "truck" as const,
    label: "Delivery charge",
    value: !settings.value
      ? "Shown at checkout"
      : Number(settings.value.shippingFee) === 0
        ? "Free"
        : money(settings.value.shippingFee),
  },
  { icon: "clock" as const, label: "Delivery time", value: "3–5 working days" },
  { icon: "cash" as const, label: "Payment", value: "Cash on delivery" },
]);

// What happens to an order, in the order it happens.
const STEPS = [
  { title: "You place your order", text: "Online, with or without an account." },
  {
    title: "We confirm it",
    text: "Usually with a quick call to your mobile number — returning customers with a good record are confirmed straight away.",
  },
  {
    title: "We ship it",
    text: "We email you when it's on its way, and you can track it any time.",
  },
  {
    title: "You pay on delivery",
    text: "Usually within 3–5 working days. Pay the courier in cash when it arrives.",
  },
];

useSeoMeta({
  title: "Shipping & delivery",
  description:
    "Delivery anywhere in Pakistan in 3–5 working days, with cash on delivery. Delivery charges, order confirmation and tracking.",
});
</script>

<template>
  <main>
    <section
      data-policy-hero
      class="bg-gradient-to-br from-primary to-primary-dark px-4 py-14 text-center text-white sm:py-16"
    >
      <h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Shipping &amp; delivery</h1>
      <p class="mx-auto mt-3 max-w-xl text-white/90">
        Delivery anywhere in Pakistan, paid in cash when it arrives.
      </p>
      <p class="mt-3 text-sm text-white/75">Last updated {{ POLICIES_UPDATED }}</p>
    </section>

    <div class="mx-auto max-w-4xl space-y-12 px-4 py-12">
      <dl data-glance class="grid gap-4 sm:grid-cols-3">
        <div
          v-for="item in glance"
          :key="item.label"
          class="flex items-center gap-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-200"
        >
          <span
            class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
          >
            <BenefitIcon :name="item.icon" class="h-6 w-6" />
          </span>
          <div>
            <dt class="text-xs font-semibold tracking-wider text-gray-500 uppercase">
              {{ item.label }}
            </dt>
            <dd class="mt-0.5 text-lg font-bold text-gray-900">{{ item.value }}</dd>
          </div>
        </div>
      </dl>

      <section>
        <h2 class="text-2xl font-bold tracking-tight text-gray-900">How delivery works</h2>
        <ol data-delivery-steps class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <li
            v-for="(step, n) in STEPS"
            :key="step.title"
            class="rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-200"
          >
            <span
              class="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-sm font-bold text-white"
              >{{ n + 1 }}</span
            >
            <h3 class="mt-3 font-semibold text-gray-900">{{ step.title }}</h3>
            <p class="mt-1 text-sm leading-relaxed text-gray-600">{{ step.text }}</p>
          </li>
        </ol>
      </section>

      <!-- The policy in full: plain h2/p, styled here like the other policy pages. -->
      <article
        class="rounded-2xl bg-white p-6 text-gray-700 shadow-sm ring-1 ring-gray-200 sm:p-10 [&_a]:font-medium [&_a]:text-primary [&_a:hover]:text-primary-dark [&_a:hover]:underline [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-gray-900 [&_h2:first-of-type]:mt-0 [&_p]:mt-3 [&_p]:leading-relaxed"
      >
        <h2>Delivery charges</h2>
        <p data-delivery-charge>
          <template v-if="!settings"
            >The delivery charge is shown in your cart and at checkout.</template
          >
          <template v-else-if="Number(settings.shippingFee) === 0"
            >Delivery is free, anywhere in Pakistan.</template
          >
          <template v-else
            >Delivery is a flat {{ money(settings.shippingFee) }} per order, anywhere in
            Pakistan.</template
          >
        </p>
        <p v-if="settings?.freeShippingThreshold">
          Free delivery on orders of {{ money(settings.freeShippingThreshold) }} or more.
        </p>

        <h2>Delivery time</h2>
        <p>
          Orders usually arrive within 3–5 working days. You'll see the expected delivery dates on
          each product page.
        </p>

        <h2>Cash on delivery</h2>
        <p>
          Pay in cash when your order arrives — there's nothing to pay online.
          <template v-if="settings?.cashOnDeliveryLimit"
            >Cash on delivery is available on orders up to
            {{ money(settings.cashOnDeliveryLimit) }}.</template
          >
        </p>

        <h2>Order confirmation</h2>
        <p>
          After you order, we may call the mobile number you gave to confirm it, then send it out —
          returning customers with a good record are often confirmed straight away. Please keep your
          phone reachable so your order isn't held up.
        </p>

        <h2>Tracking your order</h2>
        <p>
          Check on your order any time with
          <NuxtLink to="/track-order">Track your order</NuxtLink> — just your order number and
          mobile number. Signed in, it's also in <NuxtLink to="/orders">My orders</NuxtLink>.
        </p>

        <h2>Cancelling, and refused parcels</h2>
        <p>
          You can cancel an order until it ships. A parcel refused at the door comes back to us and
          the order is closed. For returns after delivery, see our
          <NuxtLink to="/policies/returns">returns &amp; exchange policy</NuxtLink>.
        </p>
      </article>

      <section
        data-delivery-help
        class="rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-gray-200"
      >
        <h2 class="text-xl font-bold tracking-tight text-gray-900">Questions about delivery?</h2>
        <p class="mt-2 text-gray-600">
          Check where your order is, read the common questions, or ask us,
          {{ storeContact.hours }}.
        </p>
        <div class="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
          <NuxtLink
            to="/track-order"
            class="rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark"
            >Track your order</NuxtLink
          >
          <NuxtLink to="/faq#delivery" class="text-sm font-semibold text-primary hover:underline"
            >Delivery questions</NuxtLink
          >
          <a
            :href="whatsappUrl()"
            target="_blank"
            rel="noopener"
            class="text-sm font-semibold text-primary hover:underline"
            >Ask us on WhatsApp</a
          >
        </div>
      </section>
    </div>
  </main>
</template>
