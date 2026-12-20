<script setup lang="ts">
const { contact: storeContact } = useStoreContact();
useSeoMeta({
  title: "Privacy policy",
  description: `What information ${SITE_NAME} collects, how it's used, who it's shared with, and your choices.`,
});

// The "On this page" list: each id is on its h2 below.
const SECTIONS = [
  { id: "collect", title: "What we collect" },
  { id: "use", title: "How we use it" },
  { id: "sharing", title: "Who we share it with" },
  { id: "cookies", title: "Cookies and your browser" },
  { id: "choices", title: "Your choices" },
  { id: "contact", title: "Contact us" },
];
</script>

<template>
  <PolicyLayout
    title="Privacy policy"
    summary="What we collect, how we use it, who sees it, and your choices."
    :updated="POLICIES_UPDATED"
    :sections="SECTIONS"
  >
    <p>
      This policy explains what information {{ SITE_NAME }} collects when you use our store, and
      what we do with it.
    </p>

    <h2 id="collect">What we collect</h2>
    <ul>
      <li>
        When you order: your name, mobile number, email, and delivery address (and a billing
        address, if you give a different one).
      </li>
      <li>When you create an account: your email and password (stored only in scrambled form).</li>
      <li>When you write a review: the name you choose to show with it.</li>
    </ul>

    <h2 id="use">How we use it</h2>
    <ul>
      <li>To deliver your order, and to call you to confirm it when needed.</li>
      <li>To send you updates about your order and answer your questions.</li>
      <li>To process returns, exchanges and refunds.</li>
    </ul>

    <h2 id="sharing">Who we share it with</h2>
    <p>
      We give our courier the name, phone number and address needed to deliver your order. We never
      sell your information.
    </p>

    <h2 id="cookies">Cookies and your browser</h2>
    <p>
      We use cookies to keep you signed in and to remember your cart and wishlist. If you tick "Save
      this information for next time" at checkout, your details are kept in your browser on that
      device only — untick it on your next order to forget them.
    </p>

    <h2 id="choices">Your choices</h2>
    <p>
      You can ask us what information we hold about you, or ask us to correct or delete it. We keep
      order records as needed for our accounts.
    </p>

    <h2 id="contact">Contact us</h2>
    <p>
      For anything about your privacy, email
      <a :href="`mailto:${storeContact.email}`">{{ storeContact.email }}</a> or see our
      <NuxtLink to="/contact">contact page</NuxtLink>.
    </p>
  </PolicyLayout>
</template>
