<script setup lang="ts">
import type { Collection } from "@kiranabar/types";

defineProps<{ collection: Collection }>();
</script>

<template>
  <!-- Opens the collection's own page. -->
  <NuxtLink
    :to="`/collections/${collection.slug}`"
    data-collection-tile
    class="relative flex aspect-square justify-center overflow-hidden rounded-lg p-4 text-center font-semibold shadow-sm transition-shadow hover:shadow-md"
    :class="
      collection.imageUrl
        ? 'items-end text-white'
        : 'items-center bg-gradient-to-br from-indigo-50 to-purple-100 text-indigo-900'
    "
  >
    <template v-if="collection.imageUrl">
      <!-- Decorative: the link's text already names the collection. -->
      <img
        :src="collection.imageUrl"
        alt=""
        width="400"
        height="400"
        loading="lazy"
        decoding="async"
        class="absolute inset-0 h-full w-full object-cover"
      />
      <span
        class="absolute inset-0 bg-gradient-to-t from-gray-900/70 via-gray-900/10 to-transparent"
        aria-hidden="true"
      />
    </template>
    <span class="relative">{{ collection.name }}</span>
  </NuxtLink>
</template>
