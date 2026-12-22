<script setup lang="ts">
/**
 * A product's video, filling the box it's put in: YouTube's still with a
 * play button until `playing` (then YouTube's player), or an uploaded file
 * in the browser's player.
 */
const props = defineProps<{
  url: string;
  /** The product's name, for the player's title. */
  name: string;
  /** The page's main picture: fetched first rather than lazily. */
  eager?: boolean;
}>();
const playing = defineModel<boolean>("playing", { default: false });

const video = computed(() => productVideo(props.url));
</script>

<template>
  <template v-if="video.youtube">
    <iframe
      v-if="playing"
      :src="video.player"
      :title="`${name} video`"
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
        :alt="`${name} video`"
        width="800"
        height="800"
        :loading="eager ? 'eager' : 'lazy'"
        :fetchpriority="eager ? 'high' : undefined"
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
</template>
