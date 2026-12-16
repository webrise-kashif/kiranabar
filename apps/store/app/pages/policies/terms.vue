<script setup lang="ts">
useSeoMeta({
  title: "Terms & conditions",
  description: `The terms for ordering from ${SITE_NAME}: orders, prices, cash on delivery, cancelling, returns and accounts.`,
});
</script>

<template>
  <PolicyLayout title="Terms & conditions" :updated="POLICIES_UPDATED">
    <p>By placing an order with {{ SITE_NAME }}, you agree to these terms.</p>

    <h2>Orders</h2>
    <p>
      After you place an order, we call you to confirm it before sending it out. We may cancel an
      order we can't confirm, or one affected by an error in a product's price or stock — we'll tell
      you if we do.
    </p>

    <h2>Prices and delivery charges</h2>
    <p>
      Prices are in Pakistani rupees. The delivery charge is shown in your cart and at checkout
      before you order — see <NuxtLink to="/policies/shipping">shipping &amp; delivery</NuxtLink>.
    </p>

    <h2>Payment</h2>
    <p>
      Orders are paid in cash on delivery, to the courier, for the total shown at checkout. Cash on
      delivery may be limited to orders up to a set amount.
    </p>

    <h2>Cancelling an order</h2>
    <p>You can cancel an order until it ships, from the order's page or by contacting us.</p>

    <h2>Returns and exchanges</h2>
    <p>
      Returns and exchanges follow our
      <NuxtLink to="/policies/returns">returns &amp; exchange policy</NuxtLink>.
    </p>

    <h2>Reviews</h2>
    <p>
      Only customers who've received a product can review it. We may hide reviews that are
      offensive, off-topic or misleading.
    </p>

    <h2>Your account</h2>
    <p>Keep your password private; you're responsible for orders placed from your account.</p>

    <h2>Contact us</h2>
    <p>Questions about these terms? See our <NuxtLink to="/contact">contact page</NuxtLink>.</p>
  </PolicyLayout>
</template>
