<script setup lang="ts">
// Signing in, creating an account, and logging out live on /account; the
// header's AccountMenu only needs to know whether someone is signed in.
const { fetchCurrentUser } = useAuth();
const route = useRoute();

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
  // The store's share image, for pages without a photo of their own
  // (product and collection pages show theirs instead). No size tags: they'd
  // stay behind, wrong, on a page that swaps in its own photo.
  ogImage: siteUrl(publicSite, DEFAULT_SHARE_IMAGE.path),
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
    <SiteHeader />

    <!-- Grows to fill the window, so the footer sits at the bottom of short pages. -->
    <div class="flex-1">
      <NuxtPage />
    </div>

    <SiteFooter />
  </div>
</template>
