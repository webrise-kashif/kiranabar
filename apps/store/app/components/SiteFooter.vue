<script setup lang="ts">
const { contact: storeContact, whatsappUrl } = useStoreContact();
// The footer: what every order comes with, then the link columns.
const FOOTER_PROMISES = [
  { icon: "cash", title: "Cash on delivery", text: "Pay when your order arrives" },
  { icon: "truck", title: "Delivery across Pakistan", text: "In 3–5 working days" },
  { icon: "returns", title: "7-day returns", text: "On unused items" },
] as const;

const FOOTER_COLUMNS = [
  {
    title: "Shop",
    links: [
      { label: "All products", to: "/products" },
      { label: "Collections", to: "/collections" },
      { label: "New arrivals", to: "/products?filter=new" },
      { label: "Clearance sale", to: "/products?filter=sale" },
      { label: "Cart", to: "/cart" },
    ],
  },
  {
    title: "Help",
    links: [
      { label: "Track order", to: "/track-order" },
      { label: "Contact us", to: "/contact" },
      { label: "FAQ", to: "/faq" },
      { label: "Shipping & delivery", to: "/policies/shipping" },
      { label: "Returns & exchanges", to: "/policies/returns" },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "Account", to: "/account" },
      { label: "My orders", to: "/orders" },
      { label: "Wishlist", to: "/wishlist" },
    ],
  },
];
</script>

<template>
  <footer class="mt-16 border-t border-gray-200 bg-white">
    <!-- What every order comes with. -->
    <div class="border-b border-gray-100 bg-primary/5">
      <ul class="mx-auto grid max-w-6xl gap-4 px-4 py-6 sm:grid-cols-3">
        <li
          v-for="promise in FOOTER_PROMISES"
          :key="promise.title"
          data-footer-promise
          class="flex items-center gap-3"
        >
          <span
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-primary shadow-sm"
          >
            <svg
              v-if="promise.icon === 'cash'"
              class="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="1.5"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M2.25 18.75a60.07 60.07 0 0 1 15.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 0 1 3 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 0 0-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 0 1-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 0 0 3 15h-.75M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm3 0h.008v.008H18V10.5Zm-12 0h.008v.008H6V10.5Z"
              />
            </svg>
            <svg
              v-else-if="promise.icon === 'truck'"
              class="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="1.5"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M8.25 18.75a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 0 1-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 0 0-3.213-9.193 2.056 2.056 0 0 0-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 0 0-10.026 0 1.106 1.106 0 0 0-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12"
              />
            </svg>
            <svg
              v-else
              class="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="1.5"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99"
              />
            </svg>
          </span>
          <span class="text-sm">
            <span class="block font-semibold text-gray-900">{{ promise.title }}</span>
            <span class="block text-gray-500">{{ promise.text }}</span>
          </span>
        </li>
      </ul>
    </div>

    <div class="mx-auto grid max-w-6xl gap-10 px-4 py-12 lg:grid-cols-5">
      <div class="text-sm lg:col-span-2">
        <BrandLogo class="h-4 text-primary" />
        <p class="mt-3 max-w-xs text-gray-500">Everything you need, all in one place.</p>
        <ul class="mt-6 space-y-3 text-gray-600">
          <li class="flex items-center gap-3">
            <svg
              class="h-4 w-4 shrink-0 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="1.5"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M8.625 12a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H8.25m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H12m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 0 1-2.555-.337A5.972 5.972 0 0 1 5.41 20.97a5.969 5.969 0 0 1-.474-.065 4.48 4.48 0 0 0 .978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25Z"
              />
            </svg>
            <a :href="whatsappUrl()" class="hover:text-primary">WhatsApp us</a>
          </li>
          <li class="flex items-center gap-3">
            <svg
              class="h-4 w-4 shrink-0 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="1.5"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 0 0 2.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 0 1-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 0 0-1.091-.852H4.5A2.25 2.25 0 0 0 2.25 4.5v2.25Z"
              />
            </svg>
            <a :href="`tel:${storeContact.phone}`" class="hover:text-primary">{{
              storeContact.phoneDisplay
            }}</a>
          </li>
          <li class="flex items-center gap-3">
            <svg
              class="h-4 w-4 shrink-0 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="1.5"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75"
              />
            </svg>
            <a :href="`mailto:${storeContact.email}`" class="break-all hover:text-primary">{{
              storeContact.email
            }}</a>
          </li>
          <li class="flex items-center gap-3 text-gray-500">
            <svg
              class="h-4 w-4 shrink-0 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="1.5"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
              />
            </svg>
            {{ storeContact.hours }}
          </li>
        </ul>
      </div>

      <div class="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-3">
        <nav
          v-for="column in FOOTER_COLUMNS"
          :key="column.title"
          :aria-label="column.title"
          class="text-sm"
        >
          <p class="text-xs font-semibold tracking-wider text-gray-900 uppercase">
            {{ column.title }}
          </p>
          <ul class="mt-4 space-y-3 text-gray-600">
            <li v-for="link in column.links" :key="link.to">
              <NuxtLink :to="link.to" class="hover:text-primary">{{ link.label }}</NuxtLink>
            </li>
          </ul>
        </nav>
      </div>
    </div>

    <div class="border-t border-gray-100">
      <div
        class="mx-auto flex max-w-6xl flex-col items-center gap-3 px-4 py-5 text-xs text-gray-500 sm:flex-row sm:justify-between"
      >
        <p>© {{ new Date().getFullYear() }} Kiranabar. All rights reserved.</p>
        <nav aria-label="Legal" class="flex flex-wrap justify-center gap-x-5 gap-y-1">
          <NuxtLink to="/about" class="hover:text-primary">About us</NuxtLink>
          <NuxtLink to="/policies/privacy" class="hover:text-primary">Privacy policy</NuxtLink>
          <NuxtLink to="/policies/terms" class="hover:text-primary"
            >Terms &amp; conditions</NuxtLink
          >
        </nav>
      </div>
    </div>
  </footer>
</template>
