<script setup lang="ts">
// Signing in, creating an account, and logging out live on /account; the
// header's AccountMenu only needs to know whether someone is signed in.
const { fetchCurrentUser } = useAuth();
const route = useRoute();

const MENU = [
  { label: "Home", to: "/" },
  { label: "Collections", to: "/collections" },
  { label: "New arrivals", to: "/products?filter=new" },
  { label: "Products", to: "/products" },
  { label: "Clearance sale", to: "/products?filter=sale" },
];

// Exact URL, query included: the router alone would count /products as
// current on every view of it (?filter=new, ?filter=sale).
const isCurrent = (to: string) => route.fullPath === to;

// The phone-size menu, opened from the Menu button; following a link closes it.
const menuOpen = ref(false);
watch(
  () => route.fullPath,
  () => {
    menuOpen.value = false;
  },
);

// Every page gets the store's name in its title, a default description and
// link preview, and one official (canonical) address -- its path on the
// public site, without filters or other query strings. Pages override what
// they know better (see pages/products/[slug].vue).
const { siteUrl: publicSite } = useRuntimeConfig().public;
const canonical = computed(() => siteUrl(publicSite, route.path));
useHead({
  titleTemplate: (title) => (title ? `${title} | ${SITE_NAME}` : SITE_NAME),
  link: [{ rel: "canonical", href: canonical }],
});
useSeoMeta({
  description: SITE_DESCRIPTION,
  ogSiteName: SITE_NAME,
  ogType: "website",
  ogUrl: canonical,
  twitterCard: "summary_large_image",
});

// Set once the client app has mounted -- the browser smoke tests wait for
// [data-hydrated] to know the page is live (a broken client bundle never
// sets it). See apps/store/e2e.
const hydrated = ref(false);

onMounted(async () => {
  hydrated.value = true;
  await fetchCurrentUser();
});
</script>

<template>
  <div class="flex min-h-screen flex-col bg-gray-50" :data-hydrated="hydrated || undefined">
    <header class="sticky top-0 z-30 border-b border-gray-200 bg-white">
      <div class="mx-auto flex max-w-6xl items-center gap-4 px-4 py-4">
        <!-- Logo and icons share the spare width equally, so the menu sits centred. -->
        <div class="flex flex-1 items-center gap-3">
          <button
            type="button"
            aria-label="Menu"
            aria-controls="mobile-menu"
            :aria-expanded="menuOpen"
            class="-ml-1 cursor-pointer rounded-md p-1 text-gray-700 hover:text-primary md:hidden"
            @click="menuOpen = !menuOpen"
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
                :d="
                  menuOpen ? 'M6 18 18 6M6 6l12 12' : 'M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5'
                "
              />
            </svg>
          </button>
          <NuxtLink to="/" class="shrink-0">
            <img
              src="/kiranabar.svg"
              alt="Kiranabar"
              width="110"
              height="14"
              class="h-auto w-[130px] max-w-full"
            />
          </NuxtLink>
        </div>

        <nav
          aria-label="Main"
          class="hidden items-center gap-6 text-sm font-medium text-gray-700 md:flex"
        >
          <NuxtLink
            v-for="item in MENU"
            :key="item.to"
            v-slot="{ href, navigate }"
            :to="item.to"
            custom
          >
            <a
              :href="href ?? item.to"
              :aria-current="isCurrent(item.to) ? 'page' : undefined"
              class="whitespace-nowrap hover:text-primary"
              :class="{ 'text-primary': isCurrent(item.to) }"
              @click="navigate"
              >{{ item.label }}</a
            >
          </NuxtLink>
        </nav>

        <div data-header-icons class="flex flex-1 items-center justify-end gap-3 text-gray-700">
          <!-- Icons only: each link is named for screen readers by aria-label. -->
          <AccountMenu />
          <NuxtLink
            to="/wishlist"
            aria-label="Wishlist"
            title="Wishlist"
            class="rounded-md p-1 hover:text-primary"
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
                d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z"
              />
            </svg>
          </NuxtLink>
          <CartIconLink />
        </div>
      </div>

      <nav
        v-if="menuOpen"
        id="mobile-menu"
        aria-label="Main"
        class="border-t border-gray-100 px-4 py-2 md:hidden"
      >
        <NuxtLink
          v-for="item in MENU"
          :key="item.to"
          v-slot="{ href, navigate }"
          :to="item.to"
          custom
        >
          <a
            :href="href ?? item.to"
            :aria-current="isCurrent(item.to) ? 'page' : undefined"
            class="block py-2 text-base font-medium hover:text-primary"
            :class="isCurrent(item.to) ? 'text-primary' : 'text-gray-700'"
            @click="navigate"
            >{{ item.label }}</a
          >
        </NuxtLink>
      </nav>
    </header>

    <!-- Grows to fill the window, so the footer sits at the bottom of short pages. -->
    <div class="flex-1">
      <NuxtPage />
    </div>

    <footer class="mt-16 border-t border-gray-200 bg-white">
      <div class="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div class="text-sm">
          <p class="text-lg font-bold text-gray-900">Kiranabar</p>
          <p class="mt-2 text-gray-500">Everything you need, all in one place.</p>
          <ul class="mt-4 space-y-2 text-gray-600">
            <li><a :href="whatsappUrl()" class="hover:text-primary">WhatsApp us</a></li>
            <li>
              <a :href="`tel:${STORE_CONTACT.phone}`" class="hover:text-primary">{{
                STORE_CONTACT.phoneDisplay
              }}</a>
            </li>
            <li>
              <a :href="`mailto:${STORE_CONTACT.email}`" class="break-all hover:text-primary">{{
                STORE_CONTACT.email
              }}</a>
            </li>
            <li class="text-xs text-gray-500">{{ STORE_CONTACT.hours }}</li>
          </ul>
        </div>
        <nav aria-label="Shop" class="text-sm">
          <p class="font-semibold text-gray-900">Shop</p>
          <ul class="mt-3 space-y-2 text-gray-600">
            <li><NuxtLink to="/products" class="hover:text-primary">All products</NuxtLink></li>
            <li><NuxtLink to="/cart" class="hover:text-primary">Cart</NuxtLink></li>
          </ul>
        </nav>
        <nav aria-label="Help" class="text-sm">
          <p class="font-semibold text-gray-900">Help</p>
          <ul class="mt-3 space-y-2 text-gray-600">
            <li>
              <NuxtLink to="/track-order" class="hover:text-primary">Track your order</NuxtLink>
            </li>
            <li><NuxtLink to="/contact" class="hover:text-primary">Contact us</NuxtLink></li>
            <li><NuxtLink to="/faq" class="hover:text-primary">FAQ</NuxtLink></li>
            <li>
              <NuxtLink to="/policies/shipping" class="hover:text-primary"
                >Shipping &amp; delivery</NuxtLink
              >
            </li>
            <li>
              <NuxtLink to="/policies/returns" class="hover:text-primary"
                >Returns &amp; exchanges</NuxtLink
              >
            </li>
          </ul>
        </nav>
        <nav aria-label="Account" class="text-sm">
          <p class="font-semibold text-gray-900">Account</p>
          <ul class="mt-3 space-y-2 text-gray-600">
            <li><NuxtLink to="/account" class="hover:text-primary">Account</NuxtLink></li>
            <li><NuxtLink to="/orders" class="hover:text-primary">My orders</NuxtLink></li>
          </ul>
        </nav>
      </div>
      <div
        class="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-gray-100 px-4 py-4 text-xs text-gray-500"
      >
        <p>© {{ new Date().getFullYear() }} Kiranabar</p>
        <NuxtLink to="/about" class="hover:text-primary">About us</NuxtLink>
        <NuxtLink to="/policies/privacy" class="hover:text-primary">Privacy policy</NuxtLink>
        <NuxtLink to="/policies/terms" class="hover:text-primary">Terms &amp; conditions</NuxtLink>
      </div>
    </footer>
  </div>
</template>
