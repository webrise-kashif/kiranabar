<script setup lang="ts">
const { fetchProducts, fetchCollections } = useCatalog();

const PAGE_SIZE = 12;

const page = ref(1);
const search = ref("");
const searchDraft = ref("");
const route = useRoute();
// Starts from ?collection= so other pages (e.g. the landing page's collection
// tiles) can link straight into a filtered catalog.
const collectionId = ref(typeof route.query.collection === "string" ? route.query.collection : "");

const { data: collections } = await useAsyncData("catalog-collections", fetchCollections);

// The header's "New arrivals" and "Clearance sale" are this page with
// ?filter=; which products qualify is the API's call (onSale/newArrivals).
const VIEWS = {
  new: { title: "New arrivals", empty: "No new arrivals right now.", query: { newArrivals: true } },
  sale: {
    title: "Clearance sale",
    empty: "Nothing is on sale right now.",
    query: { onSale: true },
  },
} as const;
const ALL_PRODUCTS = { title: "Products", empty: "No products found.", query: {} };

const view = computed(() => {
  const filter = route.query.filter;
  return typeof filter === "string" && filter in VIEWS
    ? VIEWS[filter as keyof typeof VIEWS]
    : ALL_PRODUCTS;
});

// Filtered views (?collection=, ?filter=) are for shoppers browsing; search
// engines get the full list here and each collection's own page instead.
const filtered = computed(() => Boolean(route.query.collection || route.query.filter));

useSeoMeta({
  title: () => view.value.title,
  description: () =>
    `${view.value.title} at ${SITE_NAME} — shop online with cash on delivery across Pakistan.`,
  robots: () => (filtered.value ? "noindex, follow" : undefined),
});

// A reactive key (not a fixed key + `watch`): each filter combination is
// its own cache entry, and a change refetches with this instance's current
// filters. With a fixed key, Nuxt shares the first instance's handler for
// later refreshes, so another instance's filters could be used instead.
const { data, error } = await useAsyncData(
  () => `catalog-products:${view.value.title}:${page.value}:${search.value}:${collectionId.value}`,
  () =>
    fetchProducts({
      ...view.value.query,
      page: page.value,
      pageSize: PAGE_SIZE,
      search: search.value || undefined,
      collectionId: collectionId.value || undefined,
    }),
);

const totalPages = computed(() =>
  data.value ? Math.max(1, Math.ceil(data.value.total / data.value.pageSize)) : 1,
);

function selectCollection(id: string) {
  collectionId.value = id;
  page.value = 1;
}

// A product card's collection link lands back on this page with a new
// ?collection=, which reuses this instance rather than remounting it.
watch(
  () => route.query.collection,
  (collection) => selectCollection(typeof collection === "string" ? collection : ""),
);

// Switching view from the header starts the new list from its first page.
watch(view, () => {
  page.value = 1;
});

function applySearch() {
  search.value = searchDraft.value.trim();
  page.value = 1;
}
</script>

<template>
  <main class="mx-auto max-w-6xl px-4 py-8">
    <h1 class="mb-6 text-2xl font-bold tracking-tight text-gray-900">{{ view.title }}</h1>

    <div class="mb-8 flex flex-wrap items-end gap-4">
      <form role="search" class="flex items-end gap-2" @submit.prevent="applySearch">
        <label class="block text-sm font-medium text-gray-700">
          Search
          <input
            v-model="searchDraft"
            type="search"
            placeholder="Search products"
            class="mt-1 block w-64 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
          />
        </label>
        <button
          type="submit"
          class="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark"
        >
          Search
        </button>
      </form>

      <label class="block text-sm font-medium text-gray-700">
        Collection
        <select
          :value="collectionId"
          class="mt-1 block w-48 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
          @change="selectCollection(($event.target as HTMLSelectElement).value)"
        >
          <option value="">All collections</option>
          <option
            v-for="collection in collections?.items ?? []"
            :key="collection.id"
            :value="collection.id"
          >
            {{ collection.name }}
          </option>
        </select>
      </label>
    </div>

    <p v-if="error" role="alert" class="rounded-md bg-red-50 p-4 text-sm text-red-700">
      Sorry, we couldn't load the catalog. Please try again.
    </p>
    <p v-else-if="data && data.items.length === 0" class="py-12 text-center text-gray-500">
      {{ view.empty }}
    </p>

    <div v-else class="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
      <ProductCard v-for="product in data?.items ?? []" :key="product.id" :product="product" />
    </div>

    <nav
      v-if="!error && totalPages > 1"
      aria-label="Pagination"
      class="mt-8 flex items-center justify-center gap-4 text-sm text-gray-700"
    >
      <button
        type="button"
        aria-label="Previous page"
        :disabled="page <= 1"
        class="rounded-md border border-gray-300 bg-white px-3 py-2 font-medium shadow-sm hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
        @click="page--"
      >
        Previous
      </button>
      <span>Page {{ page }} of {{ totalPages }}</span>
      <button
        type="button"
        aria-label="Next page"
        :disabled="page >= totalPages"
        class="rounded-md border border-gray-300 bg-white px-3 py-2 font-medium shadow-sm hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
        @click="page++"
      >
        Next
      </button>
    </nav>
  </main>
</template>
