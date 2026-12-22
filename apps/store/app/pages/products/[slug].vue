<script setup lang="ts">
import type { ProductImage } from "@kiranabar/types";
import { youtubeVideoId } from "@kiranabar/validation";

const route = useRoute();
const slug = computed(() => String(route.params.slug));

const { fetchProduct } = useCatalog();

const { data: product, error } = await useAsyncData(
  () => `product:${slug.value}`,
  () => fetchProduct(slug.value),
);

// The API finds a product by id too (e.g. links from an order); send those
// to the one address search engines should know it by.
if (product.value && slug.value !== product.value.slug) {
  await navigateTo(`/products/${product.value.slug}`, { redirectCode: 301, replace: true });
}

// A missing product is a real 404 to crawlers, not a page that looks fine.
if (import.meta.server && product.value === null) {
  setResponseStatus(useRequestEvent()!, 404);
}

// The store's delivery fee, for Google's product data (delivery costs in
// search results). Public, so it's fetched while rendering on the server;
// without it the data just leaves delivery out.
const { getCheckoutSettings } = useCheckoutSettings();
const { data: checkoutSettings } = await useAsyncData("checkout-settings", () =>
  getCheckoutSettings().catch(() => null),
);

const trail = computed(() => (product.value ? productTrail(product.value) : []));

const { siteUrl: publicSite } = useRuntimeConfig().public;
const productUrl = computed(() =>
  product.value ? siteUrl(publicSite, `/products/${product.value.slug}`) : undefined,
);
useSeoMeta({
  title: () =>
    product.value ? product.value.name : product.value === null ? "Product not found" : "",
  description: () => (product.value ? describeProduct(product.value) : undefined),
  robots: () => (product.value === null ? "noindex" : undefined),
  ogTitle: () => product.value?.name,
  ogDescription: () => (product.value ? describeProduct(product.value) : undefined),
  ogImage: () => (product.value ? ordered(product.value.images)[0]?.url : undefined),
});
useHead({
  // Not in useSeoMeta's list of types, but what link previews expect for a product.
  meta: () => (product.value ? [{ property: "og:type", content: "product" }] : []),
  script: () =>
    product.value && productUrl.value
      ? [
          jsonLdScript(
            productJsonLd(product.value, productUrl.value, {
              shippingFee: checkoutSettings.value?.shippingFee ?? null,
            }),
          ),
          jsonLdScript(
            breadcrumbJsonLd(
              trail.value.map((crumb) => ({
                name: crumb.name,
                url: siteUrl(publicSite, crumb.path),
              })),
            ),
          ),
        ]
      : [],
});

/** Primary first, then display order. */
function ordered(images: ProductImage[]): ProductImage[] {
  return [...images].sort(
    (a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.position - b.position,
  );
}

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
} = useProductPurchase(product);

// The chosen variant's own photos when it has any; otherwise the product's
// general gallery (photos tagged to some variant are left out of it).
const gallery = computed(() => {
  const variantImages = selectedVariant.value?.images ?? [];
  if (variantImages.length > 0) {
    return ordered(variantImages);
  }
  return ordered((product.value?.images ?? []).filter((image) => image.variantId === null));
});

const priceSaving = computed(() =>
  priced.value ? saving(priced.value.price, priced.value.salePrice) : null,
);

// Real stock, not a sales trick: shown only when it's actually running out.
const LOW_STOCK_THRESHOLD = 5;
const lowStock = computed(
  () => !needsVariant.value && available.value > 0 && available.value <= LOW_STOCK_THRESHOLD,
);

// Something can be bought: the product itself, or at least one option.
const purchasable = computed(() =>
  variants.value.length > 0
    ? variants.value.some((variant) => (variant.inventory?.quantityAvailable ?? 0) > 0)
    : available.value > 0,
);
// Computed once during server rendering and reused by the browser, so a
// page rendered just before midnight doesn't show two different dates.
const deliveryWindow = useState("delivery-window", () => expectedDelivery(new Date()));

// Browser-only, like the cart: the wishlist is identified by the shopper's
// cookies, which a server-side render doesn't have.
const wishlist = useWishlist();
const { data: savedList } = useAsyncData("wishlist", wishlist.getWishlist, {
  server: false,
  lazy: true,
});
const saved = computed(
  () => savedList.value?.items.some((item) => item.product.id === product.value?.id) ?? false,
);
const savingWishlist = ref(false);

async function toggleWishlist() {
  if (!product.value || savingWishlist.value) return;
  savingWishlist.value = true;
  try {
    savedList.value = saved.value
      ? await wishlist.removeItem(product.value.id)
      : await wishlist.addItem(product.value.id);
  } finally {
    savingWishlist.value = false;
  }
}

// A WhatsApp chat with the store (its saved number), opened with a note about this product.
const { whatsappUrl } = useStoreContact();
const requestUrl = useRequestURL();
const enquiryLink = computed(() => {
  if (!product.value) return null;
  const productUrl = `${requestUrl.origin}/products/${product.value.slug}`;
  return whatsappUrl(`Hi, I have a question about "${product.value.name}": ${productUrl}`);
});

const selectedImageId = ref<string | null>(null);
// A product's video comes first: the page opens on it, waiting to be played.
const showingVideo = ref(true);
// Whether the shopper has asked it to play (only then is YouTube's player loaded).
const playing = ref(false);

watch(selectedVariantId, () => {
  // A chosen variant (a colour, say) is shown by its photo.
  selectedImageId.value = null;
  showingVideo.value = false;
  playing.value = false;
});
const mainImage = computed(
  () => gallery.value.find((image) => image.id === selectedImageId.value) ?? gallery.value[0],
);

function showImage(id: string) {
  selectedImageId.value = id;
  showingVideo.value = false;
  playing.value = false;
}

/** Choosing the video's thumbnail means "watch it". */
function showVideo() {
  showingVideo.value = true;
  playing.value = true;
}

/**
 * A YouTube video plays in YouTube's player (privacy-enhanced mode), shown
 * as its still until played -- the player is a heavy download no shopper
 * should pay for unasked. A file plays in the browser's own player.
 */
const video = computed(() => {
  const url = product.value?.videoUrl;
  if (!url) return null;
  const id = youtubeVideoId(url);
  return id
    ? {
        youtube: true as const,
        player: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,
        still: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
      }
    : { youtube: false as const, url };
});
// The video takes the photo's place when chosen, and always when there are no photos.
const mainShowsVideo = computed(
  () => video.value !== null && (showingVideo.value || !mainImage.value),
);
</script>

<template>
  <main class="mx-auto max-w-6xl px-4 py-8">
    <p v-if="error" role="alert" class="rounded-md bg-red-50 p-4 text-sm text-red-700">
      Sorry, we couldn't load this product. Please try again.
    </p>

    <div v-else-if="product === null" class="py-16 text-center">
      <h1 class="text-2xl font-bold text-gray-900">Product not found</h1>
      <NuxtLink to="/" class="mt-4 inline-block text-sm font-medium text-primary hover:underline">
        Back to shop
      </NuxtLink>
    </div>

    <div v-else-if="product">
      <nav aria-label="Breadcrumb" class="mb-6 text-sm text-gray-500">
        <ol class="flex flex-wrap items-center gap-2">
          <template v-for="(crumb, index) in trail" :key="crumb.path">
            <li v-if="index > 0" aria-hidden="true">/</li>
            <li v-if="index < trail.length - 1">
              <NuxtLink :to="crumb.path" class="hover:text-primary">{{ crumb.name }}</NuxtLink>
            </li>
            <li v-else aria-current="page" class="text-gray-900">{{ crumb.name }}</li>
          </template>
        </ol>
      </nav>

      <div class="grid gap-8 md:grid-cols-2">
        <div>
          <div
            v-if="mainShowsVideo && video"
            class="aspect-square w-full overflow-hidden rounded-lg border border-gray-200 bg-black"
          >
            <template v-if="video.youtube">
              <iframe
                v-if="playing"
                :src="video.player"
                :title="`${product.name} video`"
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowfullscreen
                referrerpolicy="strict-origin-when-cross-origin"
                class="h-full w-full"
              />
              <button
                v-else
                type="button"
                aria-label="Play video"
                class="group relative block h-full w-full"
                @click="playing = true"
              >
                <img
                  :src="video.still"
                  :alt="`${product.name} video`"
                  width="800"
                  height="800"
                  loading="eager"
                  fetchpriority="high"
                  class="h-full w-full object-cover"
                />
                <span class="absolute inset-0 flex items-center justify-center" aria-hidden="true">
                  <span
                    class="flex h-16 w-16 items-center justify-center rounded-full bg-white/90 shadow-lg transition group-hover:scale-105 group-hover:bg-white"
                  >
                    <svg viewBox="0 0 24 24" class="ml-1 h-7 w-7 fill-gray-900">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </span>
                </span>
              </button>
            </template>
            <video
              v-else
              :src="video.url"
              controls
              :autoplay="playing"
              playsinline
              preload="metadata"
              class="h-full w-full object-contain"
            />
          </div>
          <img
            v-else-if="mainImage"
            data-main-image
            :src="mainImage.url"
            :alt="mainImage.altText ?? product.name"
            width="800"
            height="800"
            loading="eager"
            fetchpriority="high"
            class="aspect-square h-auto w-full rounded-lg border border-gray-200 object-cover"
          />
          <div v-else class="aspect-square w-full rounded-lg bg-gray-100" aria-hidden="true" />

          <div
            v-if="gallery.length > 1 || (video && gallery.length > 0)"
            data-gallery
            class="mt-4 flex gap-3"
          >
            <button
              v-if="video"
              type="button"
              aria-label="Show video"
              :aria-pressed="mainShowsVideo"
              class="relative h-20 w-20 overflow-hidden rounded-md border-2 bg-gray-900"
              :class="mainShowsVideo ? 'border-primary' : 'border-transparent'"
              @click="showVideo"
            >
              <img
                v-if="video.youtube"
                :src="video.thumbnail"
                alt=""
                width="80"
                height="80"
                loading="lazy"
                decoding="async"
                class="h-full w-full object-cover"
              />
              <span class="absolute inset-0 flex items-center justify-center" aria-hidden="true">
                <span
                  class="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 shadow"
                >
                  <svg viewBox="0 0 24 24" class="ml-0.5 h-4 w-4 fill-gray-900">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </span>
              </span>
            </button>
            <button
              v-for="(galleryImage, index) in gallery"
              :key="galleryImage.id"
              type="button"
              :aria-label="`Show image ${index + 1}`"
              :aria-pressed="!mainShowsVideo && galleryImage.id === mainImage?.id"
              class="h-20 w-20 overflow-hidden rounded-md border-2"
              :class="
                !mainShowsVideo && galleryImage.id === mainImage?.id
                  ? 'border-primary'
                  : 'border-transparent'
              "
              @click="showImage(galleryImage.id)"
            >
              <img
                :src="galleryImage.url"
                :alt="galleryImage.altText ?? product.name"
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
          <h1 class="text-3xl font-bold tracking-tight text-gray-900">{{ product.name }}</h1>
          <a
            v-if="product.rating.count > 0"
            href="#reviews"
            data-rating
            class="mt-2 inline-flex items-center gap-2 text-sm text-gray-600 hover:text-primary"
          >
            <StarRating :value="product.rating.average ?? 0" />
            <span
              >{{ product.rating.average }} ·
              {{ product.rating.count }}
              {{ product.rating.count === 1 ? "review" : "reviews" }}</span
            >
          </a>

          <p data-price class="mt-4">
            <PriceTag
              :price="priced!.price"
              :sale-price="priced!.salePrice"
              :currency="priced!.currency"
              size="lg"
            />
            <span
              v-if="priceSaving"
              data-saving
              class="ml-2 text-lg whitespace-nowrap text-gray-700"
              >| Save {{ formatMoney(priceSaving.amount, priced!.currency) }}
              <span class="text-red-600">({{ priceSaving.percentOff }}% off)</span></span
            >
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
          <p
            v-if="product.soldLast24Hours > 0"
            data-recent-sales
            class="mt-3 flex items-center gap-1.5 text-sm text-gray-700"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              class="size-5 shrink-0 text-orange-500"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M15.362 5.214A8.252 8.252 0 0 1 12 21 8.25 8.25 0 0 1 6.038 7.047 8.287 8.287 0 0 0 9 9.601a8.983 8.983 0 0 1 3.361-6.867 8.21 8.21 0 0 0 3 2.48Z"
              />
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M12 18a3.75 3.75 0 0 0 .495-7.468 5.99 5.99 0 0 0-1.925 3.547 5.975 5.975 0 0 1-2.133-1.001A3.75 3.75 0 0 0 12 18Z"
              />
            </svg>
            <span
              ><strong class="font-semibold text-gray-900">{{ product.soldLast24Hours }}</strong>
              sold in the last <strong class="font-semibold text-gray-900">24</strong> hours</span
            >
          </p>
          <p
            v-if="lowStock"
            data-low-stock
            class="mt-3 inline-block bg-[#DAA522] px-3 py-1 text-sm font-semibold text-white"
          >
            Hurry, only {{ available }} left!
          </p>

          <fieldset v-if="variants.length > 0" class="mt-6">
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
                <input
                  v-model="selectedVariantId"
                  type="radio"
                  :value="variant.id"
                  class="sr-only"
                />
                {{ describeVariant(variant.attributes) }}
              </label>
            </div>
          </fieldset>

          <form class="mt-6 flex flex-col gap-3" @submit.prevent="addToCart">
            <QuantityStepper v-model="quantity" :max="available" class="self-start" />
            <button
              type="submit"
              :disabled="!canAdd || adding"
              class="h-11 w-full cursor-pointer rounded-full bg-primary px-6 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
            >
              Add to cart
            </button>
          </form>

          <a
            v-if="enquiryLink"
            :href="enquiryLink"
            data-enquiry
            target="_blank"
            rel="noopener noreferrer"
            class="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#699C7C] text-sm font-semibold text-white shadow-sm hover:bg-[#598569]"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              class="size-5"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M8.625 12a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H8.25m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H12m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 0 1-2.555-.337A5.972 5.972 0 0 1 5.41 20.97a5.969 5.969 0 0 1-.474-.065 4.48 4.48 0 0 0 .978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25Z"
              />
            </svg>
            <span>WhatsApp</span>
          </a>

          <div class="mt-6 flex flex-wrap items-center gap-6 text-sm text-gray-700">
            <button
              type="button"
              data-wishlist
              :aria-pressed="saved"
              :disabled="savingWishlist"
              class="flex cursor-pointer items-center gap-2 hover:text-primary disabled:cursor-wait"
              @click="toggleWishlist"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                :fill="saved ? 'currentColor' : 'none'"
                stroke="currentColor"
                stroke-width="1.5"
                class="size-5"
                :class="saved ? 'text-red-500' : ''"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z"
                />
              </svg>
              <span>{{ saved ? "Remove from wishlist" : "Add to wishlist" }}</span>
            </button>
          </div>

          <p
            v-if="purchasable"
            data-delivery
            class="mt-4 flex items-center gap-2 text-sm text-gray-600"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              class="size-5 shrink-0"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
              />
            </svg>
            <span
              >Expected delivery:
              <strong class="font-semibold text-gray-900">{{ deliveryWindow }}</strong></span
            >
          </p>

          <p v-if="added" role="status" class="mt-3 text-sm font-medium text-green-700">
            Added to cart.
          </p>
          <p v-if="addError" role="alert" class="mt-3 text-sm text-red-600">{{ addError }}</p>

          <RichText
            v-if="product.description"
            :text="product.description"
            data-description
            class="mt-6 text-gray-700"
          />
        </div>
      </div>
    </div>

    <ProductReviews
      v-if="!error && product"
      :key="product.slug"
      :product="product.slug"
      class="mt-16"
    />
  </main>
</template>
