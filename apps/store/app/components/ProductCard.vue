<script setup lang="ts">
import type { Product } from "@kiranabar/types";

const props = withDefaults(
  defineProps<{
    product: Product;
    /** h2 in a plain grid (catalog); h3 under a section heading (landing page). */
    titleTag?: "h2" | "h3";
  }>(),
  { titleTag: "h2" },
);

const image = computed(
  () => props.product.images.find((candidate) => candidate.isPrimary) ?? props.product.images[0],
);

// A product with variants is sold out only when every variant is; otherwise
// its own stock counts.
const soldOut = computed(() => {
  const { variants, inventory } = props.product;
  if (variants.length > 0) {
    return variants.every((variant) => (variant.inventory?.quantityAvailable ?? 0) <= 0);
  }
  return (inventory?.quantityAvailable ?? 0) <= 0;
});

const quickViewOpen = ref(false);

// One unit straight from the card; a product with variants needs an option
// chosen first, which is what the quick view is for.
const { variants, adding, added, addError, addToCart } = useProductPurchase(() => props.product);
const hasOptions = computed(() => variants.value.length > 0);

function onAddClick() {
  if (hasOptions.value) {
    quickViewOpen.value = true;
  } else {
    addToCart();
  }
}
</script>

<template>
  <article class="group">
    <div class="relative">
      <!-- The title link is the one in the tab order; this one is for the pointer. -->
      <NuxtLink :to="`/products/${product.slug}`" class="block" tabindex="-1" aria-hidden="true">
        <img
          v-if="image"
          :src="image.url"
          :alt="image.altText ?? product.name"
          width="550"
          height="600"
          loading="lazy"
          decoding="async"
          class="aspect-[11/12] h-auto w-full bg-gray-100 object-cover"
        />
        <div v-else class="aspect-[11/12] w-full bg-gray-100" aria-hidden="true" />
      </NuxtLink>
      <span
        v-if="product.salePrice"
        data-sale
        class="pointer-events-none absolute top-4 left-4 bg-white px-2.5 py-1 text-xs tracking-wide text-gray-900 uppercase"
        >Sale</span
      >
      <span
        v-if="soldOut"
        data-sold-out
        class="pointer-events-none absolute top-4 right-4 bg-white px-2.5 py-1 text-xs tracking-wide text-gray-500 uppercase"
        >Sold out</span
      >
      <!--
        Outside the image link -- a button can't sit inside one. The panel
        shows on hover or keyboard focus, and always on touch screens, which
        have no hover.
      -->
      <div
        data-card-actions
        class="absolute right-4 bottom-4 flex flex-col rounded-lg bg-white p-1 opacity-0 shadow-sm transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
      >
        <button
          type="button"
          data-add-to-cart
          :aria-label="hasOptions ? 'Choose options' : 'Add to cart'"
          :title="hasOptions ? 'Choose options' : 'Add to cart'"
          :disabled="soldOut || adding"
          class="flex size-10 cursor-pointer items-center justify-center rounded-md text-gray-900 hover:text-primary disabled:cursor-not-allowed disabled:text-gray-300"
          @click="onAddClick"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            class="size-6"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z"
            />
          </svg>
        </button>
        <button
          type="button"
          data-quick-view
          aria-label="Quick view"
          title="Quick view"
          class="flex size-10 cursor-pointer items-center justify-center rounded-md text-gray-900 hover:text-primary"
          @click="quickViewOpen = true"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            class="size-6"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z"
            />
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
            />
          </svg>
        </button>
      </div>
    </div>
    <div class="mt-3">
      <NuxtLink
        v-if="product.collection"
        data-collection
        :to="`/collections/${product.collection.slug}`"
        class="text-sm text-gray-500 hover:text-gray-900"
        >{{ product.collection.name }}</NuxtLink
      >
      <component :is="titleTag" class="mt-1 text-base font-normal text-gray-900">
        <NuxtLink :to="`/products/${product.slug}`">{{ product.name }}</NuxtLink>
      </component>
      <p
        v-if="product.rating.count > 0"
        data-rating
        class="mt-1 flex items-center gap-1 text-xs text-gray-500"
      >
        <StarRating :value="product.rating.average ?? 0" size="sm" />
        <span data-rating-count aria-hidden="true">({{ product.rating.count }})</span>
        <span class="sr-only"
          >{{ product.rating.count }} {{ product.rating.count === 1 ? "review" : "reviews" }}</span
        >
      </p>
      <p data-price class="mt-1">
        <PriceTag
          :price="product.price"
          :sale-price="product.salePrice"
          :currency="product.currency"
          size="md"
          original-first
        />
      </p>
      <p v-if="added" role="status" class="mt-1 text-xs font-medium text-green-700">
        Added to cart.
      </p>
      <p v-if="addError" role="alert" class="mt-1 text-xs text-red-600">{{ addError }}</p>
    </div>
    <ProductQuickView v-if="quickViewOpen" :product="product" @close="quickViewOpen = false" />
  </article>
</template>
