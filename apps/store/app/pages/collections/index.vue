<script setup lang="ts">
const { fetchCollections } = useCatalog();

useSeoMeta({
  title: "Collections",
  description: `Browse every collection at ${SITE_NAME}. Cash on delivery across Pakistan.`,
});

// Every collection the shopper can see, subcollections included (the API
// returns only ACTIVE ones to shoppers).
const { data, error } = await useAsyncData("all-collections", fetchCollections);
</script>

<template>
  <main class="mx-auto max-w-6xl px-4 py-8">
    <h1 class="mb-6 text-2xl font-bold tracking-tight text-gray-900">Collections</h1>

    <p v-if="error" role="alert" class="rounded-md bg-red-50 p-4 text-sm text-red-700">
      Sorry, we couldn't load the collections. Please try again.
    </p>
    <p v-else-if="data && data.items.length === 0" class="py-12 text-center text-gray-500">
      No collections yet.
    </p>
    <div v-else class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      <CollectionTile
        v-for="collection in data?.items ?? []"
        :key="collection.id"
        :collection="collection"
      />
    </div>
  </main>
</template>
