<script setup lang="ts">
const route = useRoute();
const slug = computed(() => String(route.params.slug));
/** From ?page= -- plain links, so search engines can follow every page. */
const page = computed(() => {
  const value = Number(route.query.page);
  return Number.isInteger(value) && value > 1 ? value : 1;
});

const PAGE_SIZE = 24;

const { fetchCollection, fetchCollections, fetchProducts } = useCatalog();

// Public catalog data, rendered on the server: the page search engines index.
const { data: collection, error } = await useAsyncData(
  () => `collection:${slug.value}`,
  () => fetchCollection(slug.value),
);

// Found by id (the API accepts one too)? Send it to the address search
// engines should know it by.
if (collection.value && slug.value !== collection.value.slug) {
  await navigateTo(`/collections/${collection.value.slug}`, { redirectCode: 301, replace: true });
}

// A missing collection is a real 404 to crawlers.
if (import.meta.server && collection.value === null) {
  setResponseStatus(useRequestEvent()!, 404);
}

const collectionId = computed(() => collection.value?.id);

const { data: products, error: productsError } = await useAsyncData(
  () => `collection-products:${collectionId.value}:${page.value}`,
  () =>
    collectionId.value
      ? fetchProducts({ collectionId: collectionId.value, page: page.value, pageSize: PAGE_SIZE })
      : Promise.resolve(null),
  { watch: [collectionId, page] },
);

// Its subcollections, from the same list the Collections page shows.
const { data: allCollections } = await useAsyncData("all-collections", fetchCollections);
const subcollections = computed(() =>
  collectionId.value
    ? (allCollections.value?.items ?? []).filter((child) => child.parentId === collectionId.value)
    : [],
);

const totalPages = computed(() =>
  products.value ? Math.max(1, Math.ceil(products.value.total / products.value.pageSize)) : 1,
);
const pageLink = (number: number) =>
  number <= 1 ? `/collections/${slug.value}` : `/collections/${slug.value}?page=${number}`;

const { siteUrl: publicSite } = useRuntimeConfig().public;
const pageUrl = computed(() => siteUrl(publicSite, pageLink(page.value)));
useSeoMeta({
  title: () =>
    collection.value
      ? page.value > 1
        ? `${collection.value.name} — page ${page.value}`
        : collection.value.name
      : collection.value === null
        ? "Collection not found"
        : "",
  description: () => (collection.value ? describeCollection(collection.value) : undefined),
  robots: () => (collection.value === null ? "noindex" : undefined),
  ogImage: () => collection.value?.imageUrl ?? undefined,
});
useHead({
  // Each page of the list is its own address, so ?page= stays in it.
  link: () => (collection.value ? [{ rel: "canonical", href: pageUrl.value }] : []),
  script: () =>
    collection.value
      ? [
          jsonLdScript(
            breadcrumbJsonLd([
              { name: "Home", url: siteUrl(publicSite, "/") },
              { name: "Collections", url: siteUrl(publicSite, "/collections") },
              {
                name: collection.value.name,
                url: siteUrl(publicSite, `/collections/${collection.value.slug}`),
              },
            ]),
          ),
        ]
      : [],
});
</script>

<template>
  <main class="mx-auto max-w-6xl px-4 py-8">
    <p v-if="error" role="alert" class="rounded-md bg-red-50 p-4 text-sm text-red-700">
      Sorry, we couldn't load this collection. Please try again.
    </p>

    <div v-else-if="collection === null" class="py-16 text-center">
      <h1 class="text-2xl font-bold text-gray-900">Collection not found</h1>
      <NuxtLink
        to="/collections"
        class="mt-4 inline-block text-sm font-medium text-primary hover:underline"
        >See all collections</NuxtLink
      >
    </div>

    <div v-else-if="collection">
      <nav aria-label="Breadcrumb" class="text-sm text-gray-500">
        <ol class="flex flex-wrap items-center gap-2">
          <li><NuxtLink to="/" class="hover:text-primary">Home</NuxtLink></li>
          <li aria-hidden="true">/</li>
          <li><NuxtLink to="/collections" class="hover:text-primary">Collections</NuxtLink></li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" class="text-gray-900">{{ collection.name }}</li>
        </ol>
      </nav>

      <h1 class="mt-3 text-3xl font-bold tracking-tight text-gray-900">{{ collection.name }}</h1>
      <p v-if="collection.description" data-collection-intro class="mt-2 max-w-3xl text-gray-600">
        {{ collection.description }}
      </p>

      <section v-if="subcollections.length > 0" class="mt-8">
        <h2 class="sr-only">In this collection</h2>
        <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          <CollectionTile v-for="child in subcollections" :key="child.id" :collection="child" />
        </div>
      </section>

      <p
        v-if="productsError"
        role="alert"
        class="mt-8 rounded-md bg-red-50 p-4 text-sm text-red-700"
      >
        Sorry, we couldn't load the products. Please try again.
      </p>
      <div v-else-if="products && products.items.length === 0" class="py-12 text-center">
        <p class="text-gray-500">No products in this collection yet.</p>
        <NuxtLink
          to="/products"
          data-all-products
          class="mt-4 inline-block text-sm font-medium text-primary hover:underline"
          >See all products</NuxtLink
        >
      </div>
      <div v-else class="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
        <ProductCard v-for="item in products?.items ?? []" :key="item.id" :product="item" />
      </div>

      <nav
        v-if="totalPages > 1"
        aria-label="Pagination"
        class="mt-8 flex items-center justify-center gap-4 text-sm text-gray-700"
      >
        <NuxtLink
          v-if="page > 1"
          :to="pageLink(page - 1)"
          rel="prev"
          class="rounded-md border border-gray-300 bg-white px-3 py-2 font-medium shadow-sm hover:bg-gray-50"
          >Previous</NuxtLink
        >
        <span>Page {{ page }} of {{ totalPages }}</span>
        <NuxtLink
          v-if="page < totalPages"
          :to="pageLink(page + 1)"
          rel="next"
          class="rounded-md border border-gray-300 bg-white px-3 py-2 font-medium shadow-sm hover:bg-gray-50"
          >Next</NuxtLink
        >
      </nav>
    </div>
  </main>
</template>
