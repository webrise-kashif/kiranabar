<script setup lang="ts">
const { fetchProducts, fetchCollections } = useCatalog();
const { fetchSlides } = useSlides();

// The home page is the store itself: its own full title, not "… | Kiranabar".
useHead({
  title: `${SITE_NAME} — Everything you need, all in one place`,
  titleTemplate: "%s",
  // Who the store is, for Google: name, logo, contact details, location.
  script: [jsonLdScript(storeJsonLd(useRuntimeConfig().public.siteUrl))],
});

// Public catalog data: server-rendered (no session involved), and each
// section fails on its own so one bad request doesn't blank the page.
const { data: slides } = await useAsyncData("landing-slides", fetchSlides);
const { data: collections } = await useAsyncData("landing-collections", fetchCollections);
const { data: newArrivals, error: newArrivalsError } = await useAsyncData(
  "landing-new-arrivals",
  () => fetchProducts({ pageSize: 8 }),
);

const topCollections = computed(() =>
  (collections.value?.items ?? []).filter((collection) => collection.parentId === null).slice(0, 6),
);

// Only what the store really does -- no delivery times or guarantees it
// can't back up.
// Why shop here -- beyond cash on delivery, delivery and returns, which
// the footer's strip just below already promises.
const BENEFITS = [
  {
    icon: "track",
    title: "Track your order",
    text: "Follow it from confirmed to shipped to delivered, with email updates at every step.",
    link: { label: "Track order", to: "/track-order" },
  },
  {
    icon: "cancel",
    title: "Change your mind?",
    text: "Cancel your order yourself any time before it ships.",
  },
  {
    icon: "star",
    title: "Reviews from real buyers",
    text: "Only customers who received a product can review it, so you know what you're getting.",
  },
  {
    icon: "chat",
    title: "Help on WhatsApp",
    text: `Talk to a real person, ${STORE_CONTACT.hours}.`,
    link: { label: "Chat on WhatsApp", to: whatsappUrl(), external: true },
  },
] as const;
</script>

<template>
  <main>
    <!-- The banner stays as the fallback: no live slides, or they couldn't load. -->
    <HeroSlideshow v-if="slides?.length" :slides="slides" />
    <section v-else data-hero class="bg-gradient-to-br from-primary to-[#699C7C] text-white">
      <div class="mx-auto max-w-6xl px-4 py-20 sm:py-28">
        <h1 class="max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">
          Everything you need, all in one place
        </h1>
        <p class="mt-4 max-w-xl text-lg text-white/90">
          Browse the whole catalog, grab what's on sale, and check out in a few steps.
        </p>
        <NuxtLink
          to="/products"
          class="mt-8 inline-block rounded-md bg-white px-6 py-3 text-sm font-semibold text-primary-dark shadow-sm hover:bg-gray-50"
          >Shop all products</NuxtLink
        >
      </div>
    </section>

    <div class="mx-auto max-w-6xl space-y-16 px-4 py-16">
      <section v-if="topCollections.length > 0" data-collections>
        <h2 class="text-2xl font-bold tracking-tight text-gray-900">Shop by collection</h2>
        <div class="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <CollectionTile
            v-for="collection in topCollections"
            :key="collection.id"
            :collection="collection"
          />
        </div>
      </section>

      <section data-new-arrivals>
        <div class="flex items-baseline justify-between">
          <h2 class="text-2xl font-bold tracking-tight text-gray-900">New arrivals</h2>
          <NuxtLink to="/products" class="text-sm font-medium text-primary hover:underline"
            >View all</NuxtLink
          >
        </div>
        <p
          v-if="newArrivalsError"
          role="alert"
          class="mt-6 rounded-md bg-red-50 p-4 text-sm text-red-700"
        >
          Sorry, we couldn't load new arrivals. Please try again.
        </p>
        <div v-else class="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
          <ProductCard
            v-for="product in newArrivals?.items ?? []"
            :key="product.id"
            :product="product"
            title-tag="h3"
          />
        </div>
      </section>

      <section class="grid items-center gap-8 rounded-2xl bg-white p-8 shadow-sm md:grid-cols-2">
        <div>
          <h2 class="text-2xl font-bold tracking-tight text-gray-900">About Kiranabar</h2>
          <p class="mt-4 text-gray-600">
            Kiranabar brings the neighbourhood store online: a curated catalog, honest prices, and a
            checkout that takes minutes, not forms.
          </p>
          <NuxtLink
            to="/products"
            class="mt-6 inline-block text-sm font-semibold text-primary hover:underline"
            >Start browsing →</NuxtLink
          >
        </div>
        <div
          class="hidden aspect-video rounded-xl bg-gradient-to-br from-purple-100 to-indigo-100 md:block"
          aria-hidden="true"
        />
      </section>

      <section data-benefits>
        <div class="text-center">
          <h2 class="text-2xl font-bold tracking-tight text-gray-900">Why shop with us</h2>
          <p class="mt-2 text-gray-600">Shopping online should feel as safe as your local store.</p>
        </div>
        <ul class="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <li
            v-for="benefit in BENEFITS"
            :key="benefit.title"
            data-benefit
            class="flex gap-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:flex-col sm:gap-0 sm:p-6"
          >
            <!-- Beside the text on phones, above it from tablets up. -->
            <span
              class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
            >
              <BenefitIcon :name="benefit.icon" class="h-6 w-6" />
            </span>
            <div class="flex flex-1 flex-col">
              <h3 class="font-semibold text-gray-900 sm:mt-4">{{ benefit.title }}</h3>
              <p class="mt-1 text-sm leading-relaxed text-gray-600 sm:mt-2">{{ benefit.text }}</p>
              <template v-if="'link' in benefit">
                <a
                  v-if="'external' in benefit.link"
                  :href="benefit.link.to"
                  target="_blank"
                  rel="noopener"
                  class="mt-auto pt-3 text-sm font-semibold text-primary hover:underline sm:pt-4"
                  >{{ benefit.link.label }}</a
                >
                <NuxtLink
                  v-else
                  :to="benefit.link.to"
                  class="mt-auto pt-3 text-sm font-semibold text-primary hover:underline sm:pt-4"
                  >{{ benefit.link.label }}</NuxtLink
                >
              </template>
            </div>
          </li>
        </ul>
      </section>
    </div>
  </main>
</template>
