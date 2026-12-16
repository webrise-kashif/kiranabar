<script setup lang="ts">
useSeoMeta({
  title: "About us",
  description: `${SITE_NAME} is an online store based in Islamabad, delivering everything you need across Pakistan with cash on delivery.`,
});
</script>

<template>
  <PolicyLayout title="About Kiranabar">
    <p>
      Kiranabar is an online store based in Islamabad. Our idea is simple: everything you need, all
      in one place — delivered to your door anywhere in Pakistan.
    </p>

    <h2>Shopping with us</h2>
    <ul>
      <li>Pay in cash when your order arrives — nothing to pay online.</li>
      <li>One flat delivery charge, with delivery in 3–5 working days.</li>
      <li>{{ RETURN_DAYS }}-day returns and exchanges on unused items.</li>
      <li>Real people to talk to on WhatsApp and phone, {{ STORE_CONTACT.hours }}.</li>
    </ul>

    <p>
      <NuxtLink to="/products">Browse the shop</NuxtLink> or
      <NuxtLink to="/contact">get in touch</NuxtLink> — we'd love to hear from you.
    </p>
  </PolicyLayout>
</template>
