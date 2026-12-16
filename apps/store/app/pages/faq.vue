<script setup lang="ts">
useSeoMeta({
  title: "Frequently asked questions",
  description:
    "Cash on delivery, delivery charges and times, ordering without an account, tracking, cancelling, returns and refunds at Kiranabar.",
});
</script>

<template>
  <PolicyLayout title="Frequently asked questions">
    <div class="mt-6 divide-y divide-gray-200 border-y border-gray-200">
      <details class="group py-4">
        <summary class="cursor-pointer font-medium text-gray-900">How do I pay?</summary>
        <p>
          With cash on delivery: you pay the courier in cash when your order arrives. There's
          nothing to pay online.
        </p>
      </details>
      <details class="group py-4">
        <summary class="cursor-pointer font-medium text-gray-900">
          How much is delivery, and how long does it take?
        </summary>
        <p>
          Delivery is a flat rate per order, shown in your cart and at checkout, and usually takes
          3–5 working days anywhere in Pakistan. See
          <NuxtLink to="/policies/shipping">shipping &amp; delivery</NuxtLink>.
        </p>
      </details>
      <details class="group py-4">
        <summary class="cursor-pointer font-medium text-gray-900">
          Do I need an account to order?
        </summary>
        <p>
          No — you can check out as a guest with just your email and address. An account lets you
          see all your orders in one place and write reviews.
        </p>
      </details>
      <details class="group py-4">
        <summary class="cursor-pointer font-medium text-gray-900">
          Why did you call me after I ordered?
        </summary>
        <p>
          We call every new order's mobile number to confirm it before sending it out. Please keep
          your phone reachable so your order isn't held up.
        </p>
      </details>
      <details class="group py-4">
        <summary class="cursor-pointer font-medium text-gray-900">How do I track my order?</summary>
        <p>
          Use <NuxtLink to="/track-order">Track your order</NuxtLink> with your order number and
          mobile number — no account needed. Signed in, you'll also find every order in
          <NuxtLink to="/orders">My orders</NuxtLink>.
        </p>
      </details>
      <details class="group py-4">
        <summary class="cursor-pointer font-medium text-gray-900">Can I cancel my order?</summary>
        <p>
          Yes, until it ships — open the order and choose Cancel order, or
          <NuxtLink to="/contact">contact us</NuxtLink>.
        </p>
      </details>
      <details class="group py-4">
        <summary class="cursor-pointer font-medium text-gray-900">
          Can I return or exchange an item?
        </summary>
        <p>
          Yes, within {{ RETURN_DAYS }} days of receiving it, if it's unused, with its tags and in
          its original packaging. Ask us first — see our
          <NuxtLink to="/policies/returns">returns &amp; exchange policy</NuxtLink>.
        </p>
      </details>
      <details class="group py-4">
        <summary class="cursor-pointer font-medium text-gray-900">How do I get a refund?</summary>
        <p>
          Once your return is approved, we send the refund by bank transfer, JazzCash or Easypaisa.
          The account title and phone number must match the name and mobile number on your order.
        </p>
      </details>
      <details class="group py-4">
        <summary class="cursor-pointer font-medium text-gray-900">How can I contact you?</summary>
        <p>
          On WhatsApp or by phone at {{ STORE_CONTACT.phoneDisplay }}, or by email — see our
          <NuxtLink to="/contact">contact page</NuxtLink>. We're available
          {{ STORE_CONTACT.hours }}.
        </p>
      </details>
    </div>
  </PolicyLayout>
</template>
