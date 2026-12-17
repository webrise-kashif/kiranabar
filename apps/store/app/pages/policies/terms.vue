<script setup lang="ts">
useSeoMeta({
  title: "Terms & conditions",
  description: `The terms for ordering from ${SITE_NAME}: orders, prices, cash on delivery, cancelling, returns and accounts.`,
});

// The "On this page" list: each id is on its h2 below.
const SECTIONS = [
  { id: "orders", title: "Orders" },
  { id: "prices", title: "Prices and delivery charges" },
  { id: "payment", title: "Payment" },
  { id: "cancelling", title: "Cancelling an order" },
  { id: "returns", title: "Returns and exchanges" },
  { id: "reviews", title: "Reviews" },
  { id: "account", title: "Your account" },
  { id: "contact", title: "Contact us" },
];
</script>

<template>
  <PolicyLayout
    title="Terms & conditions"
    :summary="`The terms for ordering from ${SITE_NAME}.`"
    :updated="POLICIES_UPDATED"
    :sections="SECTIONS"
  >
    <p>By placing an order with {{ SITE_NAME }}, you agree to these terms.</p>

    <h2 id="orders">Orders</h2>
    <p>
      After you place an order, we may call you to confirm it before sending it out. We may cancel
      an order we can't confirm, or one affected by an error in a product's price or stock — we'll
      tell you if we do.
    </p>

    <h2 id="prices">Prices and delivery charges</h2>
    <p>
      Prices are in Pakistani rupees. The delivery charge is shown in your cart and at checkout
      before you order — see <NuxtLink to="/policies/shipping">shipping &amp; delivery</NuxtLink>.
    </p>

    <h2 id="payment">Payment</h2>
    <p>
      Orders are paid in cash on delivery, to the courier, for the total shown at checkout. Cash on
      delivery may be limited to orders up to a set amount.
    </p>

    <h2 id="cancelling">Cancelling an order</h2>
    <p>You can cancel an order until it ships, from the order's page or by contacting us.</p>

    <h2 id="returns">Returns and exchanges</h2>
    <p>
      Returns and exchanges follow our
      <NuxtLink to="/policies/returns">returns &amp; exchange policy</NuxtLink>.
    </p>

    <h2 id="reviews">Reviews</h2>
    <p>
      Only customers who've received a product can review it. We may hide reviews that are
      offensive, off-topic or misleading.
    </p>

    <h2 id="account">Your account</h2>
    <p>Keep your password private; you're responsible for orders placed from your account.</p>

    <h2 id="contact">Contact us</h2>
    <p>Questions about these terms? See our <NuxtLink to="/contact">contact page</NuxtLink>.</p>
  </PolicyLayout>
</template>
