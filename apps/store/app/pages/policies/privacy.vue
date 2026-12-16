<script setup lang="ts">
useSeoMeta({
  title: "Privacy policy",
  description: `What information ${SITE_NAME} collects, how it's used, who it's shared with, and your choices.`,
});
</script>

<template>
  <PolicyLayout title="Privacy policy" :updated="POLICIES_UPDATED">
    <p>
      This policy explains what information {{ SITE_NAME }} collects when you use our store, and
      what we do with it.
    </p>

    <h2>What we collect</h2>
    <ul>
      <li>
        When you order: your name, mobile number, email, and delivery address (and a billing
        address, if you give a different one).
      </li>
      <li>When you create an account: your email and password (stored only in scrambled form).</li>
      <li>When you write a review: the name you choose to show with it.</li>
    </ul>

    <h2>How we use it</h2>
    <ul>
      <li>To deliver your order, and to call you to confirm it.</li>
      <li>To send you updates about your order and answer your questions.</li>
      <li>To process returns, exchanges and refunds.</li>
    </ul>

    <h2>Who we share it with</h2>
    <p>
      We give our courier the name, phone number and address needed to deliver your order. We never
      sell your information.
    </p>

    <h2>Cookies and your browser</h2>
    <p>
      We use cookies to keep you signed in and to remember your cart and wishlist. If you tick "Save
      this information for next time" at checkout, your details are kept in your browser on that
      device only — untick it on your next order to forget them.
    </p>

    <h2>Your choices</h2>
    <p>
      You can ask us what information we hold about you, or ask us to correct or delete it. We keep
      order records as needed for our accounts.
    </p>

    <h2>Contact us</h2>
    <p>
      For anything about your privacy, email
      <a :href="`mailto:${STORE_CONTACT.email}`">{{ STORE_CONTACT.email }}</a> or see our
      <NuxtLink to="/contact">contact page</NuxtLink>.
    </p>
  </PolicyLayout>
</template>
