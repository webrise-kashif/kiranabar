<script setup lang="ts">
const { contact: storeContact, whatsappUrl } = useStoreContact();
useSeoMeta({
  title: "About us",
  description: `${SITE_NAME} is an online store based in Islamabad, delivering everything you need across Pakistan with cash on delivery.`,
});

const { fetchCollections } = useCatalog();
// Shown only when it loads: the rest of the page doesn't depend on it.
// Up to six, three to a row, so a full set fills two even rows.
const { data: collections } = await useAsyncData("about-collections", fetchCollections);
const mainCollections = computed(() =>
  (collections.value?.items ?? []).filter((collection) => collection.parentId === null).slice(0, 6),
);

const FACTS = computed(() => [
  { label: "Based in", value: storeContact.value.location },
  { label: "We deliver to", value: "Every city in Pakistan" },
  { label: "Delivery time", value: "3–5 working days" },
  { label: "Payment", value: "Cash on delivery" },
]);

// Only what the store really does; each card leads to the details.
const PROMISES = computed(
  () =>
    [
      {
        icon: "cash",
        title: "Cash on delivery",
        text: "Pay the courier in cash when your order arrives — there's nothing to pay online.",
        link: { label: "Payment questions", to: "/faq" },
      },
      {
        icon: "truck",
        title: "Delivery across Pakistan",
        text: "One flat delivery charge, delivered in 3–5 working days, with email updates as your order moves.",
        link: { label: "Shipping & delivery", to: "/policies/shipping" },
      },
      {
        icon: "returns",
        title: `${RETURN_DAYS}-day returns`,
        text: `Return or exchange unused items within ${RETURN_DAYS} days of receiving them.`,
        link: { label: "Returns & exchanges", to: "/policies/returns" },
      },
      {
        icon: "chat",
        title: "Real people to talk to",
        text: `Questions before or after you buy? We're on WhatsApp and phone, ${storeContact.value.hours}.`,
        link: { label: "Contact us", to: "/contact" },
      },
    ] as const,
);
</script>

<template>
  <main>
    <section
      data-about-hero
      class="bg-gradient-to-br from-primary to-primary-dark px-4 py-16 text-center text-white sm:py-20"
    >
      <h1 class="text-4xl font-bold tracking-tight sm:text-5xl">About Kiranabar</h1>
      <p class="mt-4 text-lg text-white/90 sm:text-xl">Everything you need, all in one place.</p>
      <p class="mt-3 flex items-center justify-center gap-1.5 text-sm text-white/75">
        <BenefitIcon name="track" class="h-4 w-4" />
        Based in Islamabad, delivering across Pakistan
      </p>
    </section>

    <div class="mx-auto max-w-6xl space-y-16 px-4 py-16">
      <section data-about-story class="grid gap-10 lg:grid-cols-3">
        <div class="lg:col-span-2">
          <h2 class="text-2xl font-bold tracking-tight text-gray-900">Who we are</h2>
          <div class="mt-5 space-y-4 text-lg leading-relaxed text-gray-600">
            <p>
              Kiranabar is an online store based in Islamabad. Our idea is simple: everything you
              need, all in one place — delivered to your door anywhere in Pakistan.
            </p>
            <p>
              We want shopping online to feel as easy and safe as your local shop. Browse our
              collections, order in a few minutes — with or without an account — and pay in cash
              when your parcel arrives. You can follow your order at every step, and if something
              isn't right, a real person is a message away.
            </p>
            <p>
              Reviews on our products come only from customers who received them, so you can see
              what other shoppers really thought before you buy.
            </p>
          </div>
        </div>
        <dl class="self-start rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div
            v-for="fact in FACTS"
            :key="fact.label"
            data-about-fact
            class="border-b border-gray-100 py-3 first:pt-0 last:border-0 last:pb-0"
          >
            <dt class="text-xs font-semibold tracking-wider text-gray-500 uppercase">
              {{ fact.label }}
            </dt>
            <dd class="mt-1 font-semibold text-gray-900">{{ fact.value }}</dd>
          </div>
        </dl>
      </section>

      <section v-if="mainCollections.length" data-about-collections>
        <div class="flex items-end justify-between gap-4">
          <h2 class="text-2xl font-bold tracking-tight text-gray-900">What you'll find here</h2>
          <NuxtLink
            to="/collections"
            class="shrink-0 text-sm font-semibold text-primary hover:underline"
            >All collections</NuxtLink
          >
        </div>
        <div class="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
          <CollectionTile
            v-for="collection in mainCollections"
            :key="collection.id"
            :collection="collection"
          />
        </div>
      </section>

      <section data-about-promises>
        <h2 class="text-2xl font-bold tracking-tight text-gray-900">Shopping with us</h2>
        <ul class="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <li
            v-for="promise in PROMISES"
            :key="promise.title"
            data-about-promise
            class="flex flex-col rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
          >
            <span
              class="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary"
            >
              <BenefitIcon :name="promise.icon" class="h-6 w-6" />
            </span>
            <h3 class="mt-4 font-semibold text-gray-900">{{ promise.title }}</h3>
            <p class="mt-2 text-sm leading-relaxed text-gray-600">{{ promise.text }}</p>
            <NuxtLink
              :to="promise.link.to"
              class="mt-auto pt-4 text-sm font-semibold text-primary hover:underline"
              >{{ promise.link.label }}</NuxtLink
            >
          </li>
        </ul>
      </section>

      <section
        data-about-contact
        class="grid gap-8 rounded-2xl bg-white p-8 shadow-sm md:grid-cols-2 md:items-center md:p-12"
      >
        <div>
          <h2 class="text-2xl font-bold tracking-tight text-gray-900">Get in touch</h2>
          <p class="mt-3 leading-relaxed text-gray-600">
            We'd love to hear from you — about a product, an order, or anything else. WhatsApp is
            the quickest way to reach us, {{ storeContact.hours }}.
          </p>
          <a
            :href="whatsappUrl()"
            target="_blank"
            rel="noopener"
            class="mt-6 inline-block rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark"
            >Message us on WhatsApp</a
          >
        </div>
        <div class="space-y-4 text-gray-700 md:border-l md:border-gray-100 md:pl-8">
          <p>
            <span class="block text-xs font-semibold tracking-wider text-gray-500 uppercase"
              >Phone</span
            >
            <a
              :href="`tel:${storeContact.phone}`"
              class="font-medium text-primary hover:text-primary-dark"
              >{{ storeContact.phoneDisplay }}</a
            >
          </p>
          <p>
            <span class="block text-xs font-semibold tracking-wider text-gray-500 uppercase"
              >Email</span
            >
            <a
              :href="`mailto:${storeContact.email}`"
              class="font-medium break-all text-primary hover:text-primary-dark"
              >{{ storeContact.email }}</a
            >
          </p>
          <p class="pt-2">
            <NuxtLink to="/products" class="text-sm font-semibold text-primary hover:underline"
              >Start shopping</NuxtLink
            >
          </p>
        </div>
      </section>
    </div>
  </main>
</template>
