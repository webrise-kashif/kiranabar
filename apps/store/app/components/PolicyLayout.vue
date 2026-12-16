<script setup lang="ts">
/**
 * The frame for the store's written pages (policies, FAQ, about): a title,
 * when it was last updated, and readable body text. The page supplies the
 * content, using plain h2/p/ul/a -- styled here.
 */
defineProps<{ title: string; updated?: string }>();
</script>

<template>
  <main class="mx-auto max-w-3xl px-4 py-10">
    <article
      class="rounded-xl border border-gray-200 bg-white p-6 text-gray-700 shadow-sm sm:p-10 [&_a]:font-medium [&_a]:text-primary [&_a:hover]:text-primary-dark [&_a:hover]:underline [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-gray-900 [&_li]:mt-1.5 [&_p]:mt-3 [&_p]:leading-relaxed [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5"
    >
      <h1 class="text-3xl font-bold tracking-tight text-gray-900">{{ title }}</h1>
      <p v-if="updated" class="!mt-2 text-sm text-gray-500">Last updated {{ updated }}</p>
      <slot />
    </article>
  </main>
</template>
