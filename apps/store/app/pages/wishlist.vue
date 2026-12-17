<script setup lang="ts">
import type { Product } from "@kiranabar/types";

// A shopper's own page: nothing for search engines (robots.txt says so too).
useSeoMeta({ title: "Wishlist", robots: "noindex" });

const { getWishlist, removeItem } = useWishlist();

// Browser-only (server: false), like the cart: the wishlist is identified by
// the browser's cookies (guest token or session), which a server-side
// render's fetch doesn't carry.
const { data: wishlist, error } = useAsyncData("wishlist", getWishlist, {
  server: false,
  lazy: true,
});

const removeError = ref<string | null>(null);

async function remove(productId: string) {
  removeError.value = null;
  try {
    wishlist.value = await removeItem(productId);
  } catch (err) {
    removeError.value = err instanceof Error ? err.message : "Couldn't remove it";
  }
}

function photo(product: Product) {
  const general = product.images.filter((image) => image.variantId === null);
  return general.find((image) => image.isPrimary) ?? general[0] ?? product.images[0];
}
</script>

<template>
  <main class="mx-auto max-w-4xl px-4 py-8">
    <h1 class="mb-6 text-2xl font-bold tracking-tight text-gray-900">My wishlist</h1>

    <p v-if="error" role="alert" class="rounded-md bg-red-50 p-4 text-sm text-red-700">
      Sorry, we couldn't load your wishlist. Please try again.
    </p>
    <p v-if="removeError" role="alert" class="mb-4 text-sm text-red-600">{{ removeError }}</p>

    <div v-if="wishlist && wishlist.items.length === 0" class="py-12 text-center text-gray-500">
      <p>Your wishlist is empty.</p>
      <NuxtLink
        to="/products"
        class="mt-4 inline-block text-sm font-medium text-primary hover:underline"
        >Browse products</NuxtLink
      >
    </div>

    <ul v-else-if="wishlist" class="divide-y divide-gray-200 border-y border-gray-200">
      <li
        v-for="{ product } in wishlist.items"
        :key="product.id"
        data-wishlist-item
        class="flex items-center gap-4 py-4"
      >
        <NuxtLink
          :to="`/products/${product.slug}`"
          class="shrink-0"
          tabindex="-1"
          aria-hidden="true"
        >
          <img
            v-if="photo(product)"
            :src="photo(product)!.url"
            alt=""
            width="80"
            height="80"
            loading="lazy"
            decoding="async"
            class="h-20 w-20 bg-gray-100 object-cover"
          />
          <div v-else class="h-20 w-20 bg-gray-100" />
        </NuxtLink>
        <div class="min-w-0 flex-1">
          <NuxtLink
            :to="`/products/${product.slug}`"
            class="font-medium text-gray-900 hover:text-primary"
            >{{ product.name }}</NuxtLink
          >
          <p class="mt-1">
            <PriceTag
              :price="product.price"
              :sale-price="product.salePrice"
              :currency="product.currency"
              size="md"
              original-first
            />
          </p>
        </div>
        <button
          type="button"
          class="cursor-pointer text-sm text-gray-500 hover:text-red-600"
          :aria-label="`Remove ${product.name} from wishlist`"
          @click="remove(product.id)"
        >
          Remove
        </button>
      </li>
    </ul>
  </main>
</template>
