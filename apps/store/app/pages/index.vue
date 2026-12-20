<script setup lang="ts">
const { contact: storeContact, whatsappUrl } = useStoreContact();
const { fetchProducts, fetchCollections } = useCatalog();
const { fetchSlides } = useSlides();

// Read during setup: Nuxt's composables don't work inside a computed later on.
const siteUrl = useRuntimeConfig().public.siteUrl;

// The home page is the store itself: its own full title, not "… | Kiranabar".
useHead({
  title: `${SITE_NAME} — Everything you need, all in one place`,
  titleTemplate: "%s",
  // Who the store is, for Google: name, logo, contact details, location.
  script: computed(() => [jsonLdScript(storeJsonLd(siteUrl, storeContact.value))]),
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

// Beside "About Kiranabar": four top-level collections' photos -- or the
// brand panel until four of them have one.
const aboutCollage = computed(() => {
  const withPhotos = (collections.value?.items ?? []).filter(
    (collection) => collection.parentId === null && collection.imageUrl,
  );
  return withPhotos.length >= 4 ? withPhotos.slice(0, 4) : [];
});

// Why shop here -- beyond cash on delivery, delivery and returns, which
// the footer's strip just below already promises.
const BENEFITS = computed(
  () =>
    [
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
        text: `Talk to a real person, ${storeContact.value.hours}.`,
        link: { label: "Chat on WhatsApp", to: whatsappUrl(), external: true },
      },
    ] as const,
);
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
    </div>

    <!-- Full width, edge to edge; its text still lines up with the column's. -->
    <section data-about class="grid border-y border-gray-200 bg-white md:grid-cols-2">
      <div
        data-about-text
        class="flex flex-col justify-center px-4 py-12 md:py-16 md:pr-12 md:pl-[max(1rem,calc((100vw-72rem)/2+1rem))]"
      >
        <h2 class="text-3xl font-bold tracking-tight text-gray-900">About Kiranabar</h2>
        <p class="mt-3 text-lg font-medium text-primary">Everything you need, all in one place.</p>
        <div class="mt-5 space-y-4 leading-relaxed text-gray-600">
          <p>
            Kiranabar is an online store based in Islamabad, bringing the convenience of your local
            shop to your phone. Browse our collections, order in a few minutes — with or without an
            account — and have it delivered to your door anywhere in Pakistan.
          </p>
          <p>
            There's nothing to pay online: pay in cash when your parcel arrives, and follow your
            order at every step. If you have a question before or after you buy, a real person is on
            WhatsApp and phone, {{ storeContact.hours }}.
          </p>
        </div>
        <div class="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <NuxtLink
            to="/products"
            class="rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark"
            >Start shopping</NuxtLink
          >
          <NuxtLink to="/about" class="text-sm font-semibold text-primary hover:underline"
            >Our story</NuxtLink
          >
        </div>
      </div>

      <!-- Four of the store's own collection photos, each leading to it. -->
      <ul
        v-if="aboutCollage.length"
        data-about-collage
        class="order-first grid grid-cols-2 gap-1 md:order-none md:min-h-[34rem] md:grid-rows-2"
      >
        <li v-for="collection in aboutCollage" :key="collection.id">
          <NuxtLink
            :to="`/collections/${collection.slug}`"
            class="group relative block aspect-square overflow-hidden bg-gray-100 md:aspect-auto md:h-full"
          >
            <img
              :src="collection.imageUrl!"
              alt=""
              width="400"
              height="400"
              loading="lazy"
              decoding="async"
              class="h-full w-full object-cover transition duration-300 group-hover:scale-105"
            />
            <span
              class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-4 pt-10 pb-3 text-sm font-semibold text-white sm:text-base"
              >{{ collection.name }}</span
            >
          </NuxtLink>
        </li>
      </ul>
      <!-- Until there are enough photos: the brand. -->
      <div
        v-else
        data-brand-panel
        class="order-first flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-primary to-primary-dark px-8 py-16 text-center text-white md:order-none md:min-h-[34rem]"
      >
        <BrandLogo class="h-7 text-white" />
        <p class="text-white/90">Everything you need, all in one place.</p>
        <p class="flex items-center gap-1.5 text-sm text-white/75">
          <BenefitIcon name="track" class="h-4 w-4" />
          {{ storeContact.location }}
        </p>
      </div>
    </section>

    <div class="mx-auto max-w-6xl space-y-16 px-4 py-16">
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
