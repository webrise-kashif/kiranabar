<script setup lang="ts">
import type { NuxtError } from "#app";

/**
 * Shown instead of the whole app (app.vue) when a page doesn't exist or
 * something breaks -- so it brings the store's header and footer itself.
 * Nuxt keeps the error's status code (a real 404 for a missing page).
 */
const props = defineProps<{ error: NuxtError }>();
const notFound = computed(() => props.error.statusCode === 404);

const { fetchCurrentUser } = useAuth();

// Not under app.vue's title template, so the full title is set here.
useHead({
  title: () => `${notFound.value ? "Page not found" : "Something went wrong"} | ${SITE_NAME}`,
});
useSeoMeta({ robots: "noindex" });

const NEXT_STEPS = [
  { label: "Home", to: "/" },
  { label: "All products", to: "/products" },
  { label: "Collections", to: "/collections" },
  { label: "Track order", to: "/track-order" },
  { label: "Contact us", to: "/contact" },
];

// Same signal as app.vue: the browser tests wait for it to know the page is live.
const hydrated = ref(false);
onMounted(async () => {
  hydrated.value = true;
  await fetchCurrentUser();
});
</script>

<template>
  <div class="flex min-h-screen flex-col bg-gray-50" :data-hydrated="hydrated || undefined">
    <SiteHeader />

    <main class="mx-auto w-full max-w-2xl flex-1 px-4 py-16 text-center">
      <p class="text-sm font-semibold tracking-wider text-primary uppercase">
        {{ notFound ? "Error 404" : `Error ${error.statusCode}` }}
      </p>

      <template v-if="notFound">
        <h1 class="mt-2 text-3xl font-bold tracking-tight text-gray-900">
          We can't find that page
        </h1>
        <p class="mt-3 text-gray-600">The link may be broken, or the page may have moved.</p>

        <!-- A plain GET form: it searches even before the page's JavaScript loads. -->
        <form
          role="search"
          action="/products"
          method="get"
          class="mx-auto mt-8 flex max-w-md gap-2"
        >
          <label class="sr-only" for="not-found-search">Search products</label>
          <input
            id="not-found-search"
            name="q"
            type="search"
            placeholder="Search products"
            class="block w-full rounded-md border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            class="rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark"
          >
            Search
          </button>
        </form>

        <nav aria-label="Where to go next" data-next-steps class="mt-10">
          <p class="text-sm font-medium text-gray-900">Or try one of these:</p>
          <ul class="mt-4 flex flex-wrap justify-center gap-3">
            <li v-for="step in NEXT_STEPS" :key="step.to">
              <NuxtLink
                :to="step.to"
                class="inline-block rounded-full border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm hover:border-primary hover:text-primary"
                >{{ step.label }}</NuxtLink
              >
            </li>
          </ul>
        </nav>
      </template>

      <template v-else>
        <h1 class="mt-2 text-3xl font-bold tracking-tight text-gray-900">Something went wrong</h1>
        <p class="mt-3 text-gray-600">Please try again in a moment.</p>
        <button
          type="button"
          data-home
          class="mt-8 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark"
          @click="clearError({ redirect: '/' })"
        >
          Back to the home page
        </button>
      </template>
    </main>

    <SiteFooter />
  </div>
</template>
