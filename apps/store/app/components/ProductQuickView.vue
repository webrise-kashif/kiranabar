<script setup lang="ts">
import type { Product } from "@kiranabar/types";

/**
 * A product's essentials in a modal over the listing. Built from the
 * listing's own data (the catalog already returns images, variants, and
 * stock), so opening it costs no request.
 */
const props = defineProps<{ product: Product }>();
const emit = defineEmits<{ close: [] }>();

const {
  variants,
  selectedVariantId,
  selectedVariant,
  needsVariant,
  priced,
  available,
  canAdd,
  quantity,
  adding,
  added,
  addError,
  addToCart,
} = useProductPurchase(() => props.product);

// The chosen variant's own photo when it has one; otherwise the product's
// general (non-variant) primary photo.
const image = computed(() => {
  const variantImages = selectedVariant.value?.images ?? [];
  const general = props.product.images.filter((candidate) => candidate.variantId === null);
  for (const images of [variantImages, general]) {
    const found = images.find((candidate) => candidate.isPrimary) ?? images[0];
    if (found) return found;
  }
  return undefined;
});

// Like the product page: a product's video comes first, waiting to be played.
const showingVideo = ref(true);
const playing = ref(false);
// A chosen variant (a colour, say) is shown by its photo.
watch(selectedVariantId, () => {
  showingVideo.value = false;
  playing.value = false;
});
const showsVideo = computed(() => !!props.product.videoUrl && (showingVideo.value || !image.value));

const closeButton = ref<HTMLButtonElement | null>(null);

// On the document, not the dialog: adding to the cart disables the submit
// button mid-request, which drops focus to <body>, outside the dialog.
function closeOnEscape(event: KeyboardEvent) {
  if (event.key === "Escape") emit("close");
}
onMounted(() => {
  closeButton.value?.focus();
  document.addEventListener("keydown", closeOnEscape);
});
onBeforeUnmount(() => document.removeEventListener("keydown", closeOnEscape));
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/60 p-4"
    @click.self="emit('close')"
  >
    <div
      role="dialog"
      aria-modal="true"
      :aria-label="product.name"
      class="relative grid max-h-full w-full max-w-3xl gap-6 overflow-y-auto rounded-lg bg-white p-6 shadow-xl md:grid-cols-2"
    >
      <button
        ref="closeButton"
        type="button"
        aria-label="Close"
        class="absolute top-3 right-3 z-10 rounded-md bg-white/90 px-2 py-1 text-xl leading-none text-gray-500 shadow-sm hover:bg-gray-100 hover:text-gray-900"
        @click="emit('close')"
      >
        ×
      </button>

      <div>
        <div v-if="showsVideo" class="aspect-square w-full overflow-hidden rounded-md bg-black">
          <ProductVideoPlayer
            v-model:playing="playing"
            :url="product.videoUrl!"
            :name="product.name"
          />
        </div>
        <img
          v-else-if="image"
          :src="image.url"
          :alt="image.altText ?? product.name"
          width="600"
          height="600"
          loading="lazy"
          decoding="async"
          class="aspect-square h-auto w-full rounded-md object-cover"
        />
        <div v-else class="aspect-square w-full rounded-md bg-gray-100" aria-hidden="true" />

        <div v-if="product.videoUrl && image" class="mt-3 flex gap-3">
          <ProductVideoThumbnail
            :url="product.videoUrl"
            :pressed="showsVideo"
            @click="
              showingVideo = true;
              playing = true;
            "
          />
          <button
            type="button"
            aria-label="Show image 1"
            :aria-pressed="!showsVideo"
            class="h-20 w-20 overflow-hidden rounded-md border-2"
            :class="!showsVideo ? 'border-primary' : 'border-transparent'"
            @click="
              showingVideo = false;
              playing = false;
            "
          >
            <img
              :src="image.url"
              :alt="image.altText ?? product.name"
              width="80"
              height="80"
              loading="lazy"
              decoding="async"
              class="h-full w-full object-cover"
            />
          </button>
        </div>
      </div>

      <div>
        <h2 class="pr-8 text-xl font-bold tracking-tight text-gray-900">{{ product.name }}</h2>
        <p class="mt-2">
          <PriceTag
            :price="priced!.price"
            :sale-price="priced!.salePrice"
            :currency="priced!.currency"
            size="lg"
          />
        </p>
        <p
          data-stock
          class="mt-2 text-sm font-medium"
          :class="
            needsVariant ? 'text-gray-500' : available > 0 ? 'text-[#699C7C]' : 'text-red-600'
          "
        >
          {{ needsVariant ? "Choose an option" : available > 0 ? "In stock" : "Out of stock" }}
        </p>

        <fieldset v-if="variants.length > 0" class="mt-4">
          <legend class="text-sm font-medium text-gray-700">Options</legend>
          <div class="mt-2 flex flex-wrap gap-2">
            <label
              v-for="variant in variants"
              :key="variant.id"
              class="cursor-pointer rounded-md border px-3 py-2 text-sm"
              :class="
                variant.id === selectedVariantId
                  ? 'border-primary bg-primary/10 text-primary-dark'
                  : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
              "
            >
              <input v-model="selectedVariantId" type="radio" :value="variant.id" class="sr-only" />
              {{ describeVariant(variant.attributes) }}
            </label>
          </div>
        </fieldset>

        <form class="mt-4 flex items-end gap-3" @submit.prevent="addToCart">
          <label class="block text-sm font-medium text-gray-700">
            Quantity
            <input
              v-model.number="quantity"
              type="number"
              min="1"
              :max="Math.max(available, 1)"
              class="mt-1 block w-20 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
            />
          </label>
          <button
            type="submit"
            :disabled="!canAdd || adding"
            class="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
          >
            Add to cart
          </button>
        </form>
        <p v-if="added" role="status" class="mt-3 text-sm font-medium text-green-700">
          Added to cart.
        </p>
        <p v-if="addError" role="alert" class="mt-3 text-sm text-red-600">{{ addError }}</p>

        <RichText
          v-if="product.description"
          :text="product.description"
          class="mt-4 line-clamp-3 text-sm text-gray-700"
        />
        <NuxtLink
          :to="`/products/${product.slug}`"
          class="mt-6 inline-block text-sm font-medium text-primary hover:underline"
          >View full details</NuxtLink
        >
      </div>
    </div>
  </div>
</template>
