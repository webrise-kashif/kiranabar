<script setup lang="ts">
// Five stars filled to the nearest half star, read out as the exact rating.
const props = withDefaults(defineProps<{ value: number; size?: "sm" | "md" | "lg" }>(), {
  size: "md",
});

const STAR =
  "M10.868 2.884c-.321-.772-1.415-.772-1.736 0l-1.83 4.401-4.753.381c-.833.067-1.171 1.107-.536 1.651l3.62 3.102-1.106 4.637c-.194.813.691 1.456 1.405 1.02L10 15.591l4.069 2.485c.713.436 1.598-.207 1.404-1.02l-1.106-4.637 3.62-3.102c.635-.544.297-1.584-.536-1.65l-4.752-.382-1.831-4.401Z";

const stars = computed(() => {
  const halves = Math.round(props.value * 2);
  return [1, 2, 3, 4, 5].map((star) =>
    halves >= star * 2 ? "full" : halves === star * 2 - 1 ? "half" : "empty",
  );
});

const sizeClass = computed(() => ({ sm: "size-3.5", md: "size-4", lg: "size-6" })[props.size]);
</script>

<template>
  <span
    role="img"
    :aria-label="`Rated ${value} out of 5`"
    class="inline-flex shrink-0 items-center gap-0.5"
  >
    <span
      v-for="(fill, index) in stars"
      :key="index"
      :data-star="fill"
      class="relative inline-block"
      :class="sizeClass"
    >
      <svg
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
        class="size-full text-gray-300"
      >
        <path fill-rule="evenodd" clip-rule="evenodd" :d="STAR" />
      </svg>
      <span
        v-if="fill !== 'empty'"
        class="absolute inset-y-0 left-0 overflow-hidden"
        :class="fill === 'full' ? 'w-full' : 'w-1/2'"
      >
        <svg
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
          class="text-[#DAA522]"
          :class="sizeClass"
        >
          <path fill-rule="evenodd" clip-rule="evenodd" :d="STAR" />
        </svg>
      </span>
    </span>
  </span>
</template>
