<script setup lang="ts">
/**
 * The frame for the store's legal pages (privacy, terms): a header band, an
 * "On this page" list of the sections, and the text in a reading card. The
 * page supplies the content as plain h2/p/ul/a -- styled here -- and gives
 * each h2 the id its entry in `sections` points to.
 */
defineProps<{
  title: string;
  summary?: string;
  updated?: string;
  sections?: { id: string; title: string }[];
}>();
</script>

<template>
  <main>
    <section
      data-policy-hero
      class="bg-gradient-to-br from-primary to-primary-dark px-4 py-14 text-center text-white sm:py-16"
    >
      <h1 class="text-3xl font-bold tracking-tight sm:text-4xl">{{ title }}</h1>
      <p v-if="summary" class="mx-auto mt-3 max-w-xl text-white/90">{{ summary }}</p>
      <p v-if="updated" class="mt-3 text-sm text-white/75">Last updated {{ updated }}</p>
    </section>

    <div
      class="mx-auto grid max-w-5xl gap-8 px-4 py-12"
      :class="{ 'lg:grid-cols-[14rem_1fr]': sections?.length }"
    >
      <nav
        v-if="sections?.length"
        aria-label="On this page"
        class="self-start rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-200 lg:sticky lg:top-24"
      >
        <p class="text-xs font-semibold tracking-wider text-gray-500 uppercase">On this page</p>
        <ul class="mt-3 space-y-2 text-sm">
          <li v-for="section in sections" :key="section.id">
            <a :href="`#${section.id}`" class="text-gray-700 hover:text-primary">{{
              section.title
            }}</a>
          </li>
        </ul>
      </nav>

      <div class="min-w-0">
        <article
          class="rounded-2xl bg-white p-6 text-gray-700 shadow-sm ring-1 ring-gray-200 sm:p-10 [&_a]:font-medium [&_a]:text-primary [&_a:hover]:text-primary-dark [&_a:hover]:underline [&_h2]:mt-8 [&_h2]:scroll-mt-24 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-gray-900 [&_li]:mt-1.5 [&_p]:mt-3 [&_p]:leading-relaxed [&_p:first-child]:mt-0 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5"
        >
          <slot />
        </article>
      </div>
    </div>
  </main>
</template>
