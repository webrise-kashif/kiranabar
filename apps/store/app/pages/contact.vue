<script setup lang="ts">
useSeoMeta({
  title: "Contact us",
  description: `Contact ${SITE_NAME} on WhatsApp, by phone or email. ${STORE_CONTACT.hours}.`,
});
</script>

<template>
  <main class="mx-auto max-w-3xl px-4 py-10">
    <h1 class="text-3xl font-bold tracking-tight text-gray-900">Contact us</h1>
    <p class="mt-2 text-gray-600">
      Questions about a product or an order? We're happy to help — WhatsApp is the quickest.
    </p>

    <div class="mt-8 grid gap-4 sm:grid-cols-2">
      <section class="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 class="text-sm font-semibold text-gray-900">WhatsApp</h2>
        <a
          :href="whatsappUrl()"
          class="mt-3 inline-block rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark"
          >Message us on WhatsApp</a
        >
      </section>
      <section class="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 class="text-sm font-semibold text-gray-900">Phone</h2>
        <a
          :href="`tel:${STORE_CONTACT.phone}`"
          class="mt-3 block text-lg font-medium text-primary hover:text-primary-dark"
          >{{ STORE_CONTACT.phoneDisplay }}</a
        >
      </section>
      <section class="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 class="text-sm font-semibold text-gray-900">Email</h2>
        <a
          :href="`mailto:${STORE_CONTACT.email}`"
          class="mt-3 block font-medium break-all text-primary hover:text-primary-dark"
          >{{ STORE_CONTACT.email }}</a
        >
      </section>
      <section class="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 class="text-sm font-semibold text-gray-900">Where and when</h2>
        <p class="mt-3 text-gray-700">{{ STORE_CONTACT.location }}</p>
        <p class="text-gray-700">{{ STORE_CONTACT.hours }}</p>
      </section>
    </div>

    <p class="mt-8 text-sm text-gray-600">
      Many answers are in our
      <NuxtLink to="/faq" class="font-medium text-primary hover:underline">FAQ</NuxtLink>.
    </p>
  </main>
</template>
