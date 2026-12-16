<script setup lang="ts">
import { STORE_CURRENCY } from "@kiranabar/validation";

const { getCheckoutSettings } = useCheckoutSettings();

// Public and the same for everyone, so rendered on the server: the page's
// prices are always the ones checkout charges. A failed load just leaves
// the charges out -- the rest of the page still explains delivery.
const { data: settings } = await useAsyncData("shipping-settings", () =>
  getCheckoutSettings().catch(() => null),
);

const money = (amount: string) => formatMoney(amount, STORE_CURRENCY);

useSeoMeta({
  title: "Shipping & delivery",
  description:
    "Delivery anywhere in Pakistan in 3–5 working days, with cash on delivery. Delivery charges, order confirmation and tracking.",
});
</script>

<template>
  <PolicyLayout title="Shipping & delivery" :updated="POLICIES_UPDATED">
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
      Orders usually arrive within 3–5 working days. You'll see the expected delivery dates on each
      product page.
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
      After you order, we call the mobile number you gave to confirm it, then send it out. Please
      keep your phone reachable so your order isn't held up.
    </p>

    <h2>Tracking your order</h2>
    <p>
      Check on your order any time with
      <NuxtLink to="/track-order">Track your order</NuxtLink> — just your order number and mobile
      number. Signed in, it's also in <NuxtLink to="/orders">My orders</NuxtLink>.
    </p>

    <h2>Cancelling, and refused parcels</h2>
    <p>
      You can cancel an order until it ships. A parcel refused at the door comes back to us and the
      order is closed. For returns after delivery, see our
      <NuxtLink to="/policies/returns">returns &amp; exchange policy</NuxtLink>.
    </p>
  </PolicyLayout>
</template>
