<script setup lang="ts">
/** The video's tile in a product's thumbnail strip (YouTube's still, or a dark tile), with a play mark. */
const props = defineProps<{ url: string; pressed: boolean }>();

const video = computed(() => productVideo(props.url));
</script>

<template>
  <button
    type="button"
    aria-label="Show video"
    :aria-pressed="pressed"
    class="relative h-20 w-20 overflow-hidden rounded-md border-2 bg-gray-900"
    :class="pressed ? 'border-primary' : 'border-transparent'"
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
      <span class="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 shadow">
        <svg viewBox="0 0 24 24" class="ml-0.5 h-4 w-4 fill-gray-900">
          <path d="M8 5v14l11-7z" />
        </svg>
      </span>
    </span>
  </button>
</template>
