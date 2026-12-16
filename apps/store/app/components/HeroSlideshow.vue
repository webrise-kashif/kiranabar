<script setup lang="ts">
import type { Slide } from "@kiranabar/types";

const props = defineProps<{ slides: Slide[] }>();

const AUTOPLAY_MS = 5000;
/** How far (px) a pointer must travel to count as a swipe rather than a tap. */
const SWIPE_PX = 50;

const current = ref(0);
const many = computed(() => props.slides.length > 1);

function show(index: number) {
  const count = props.slides.length;
  current.value = ((index % count) + count) % count;
}

// Autoplay: browser-only (timers and matchMedia don't exist while server
// rendering), off for a single slide or when the visitor asked their device
// for reduced motion, and paused while hovered or focused.
let timer: ReturnType<typeof setInterval> | undefined;
const hovered = ref(false);
const focused = ref(false);
const reducedMotion = ref(false);

function stop() {
  clearInterval(timer);
  timer = undefined;
}

function restart() {
  stop();
  if (many.value && !reducedMotion.value && !hovered.value && !focused.value) {
    timer = setInterval(() => show(current.value + 1), AUTOPLAY_MS);
  }
}

/** A visitor's own move: go there, and give them a full interval before the next. */
function go(index: number) {
  show(index);
  restart();
}

onMounted(() => {
  reducedMotion.value = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  restart();
});
onBeforeUnmount(stop);
watch([hovered, focused], restart);

const swipeStartX = ref<number | null>(null);

function swipeEnd(event: PointerEvent) {
  if (swipeStartX.value === null) return;
  const distance = event.clientX - swipeStartX.value;
  swipeStartX.value = null;
  if (Math.abs(distance) >= SWIPE_PX) {
    go(current.value + (distance < 0 ? 1 : -1));
  }
}

const isInternal = (url: string) => url.startsWith("/");
</script>

<template>
  <section
    data-slideshow
    aria-roledescription="carousel"
    aria-label="Featured"
    class="relative overflow-hidden bg-gray-900 text-white"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
    @focusin="focused = true"
    @focusout="focused = false"
  >
    <div
      data-slides
      class="relative h-[30rem] touch-pan-y select-none sm:h-[26rem] lg:h-[32rem]"
      @pointerdown="swipeStartX = $event.clientX"
      @pointerup="swipeEnd"
      @pointercancel="swipeStartX = null"
    >
      <div
        v-for="(slide, index) in slides"
        :key="slide.id"
        data-slide
        role="group"
        aria-roledescription="slide"
        :aria-label="`${index + 1} of ${slides.length}`"
        :aria-hidden="index === current ? undefined : 'true'"
        :inert="index !== current"
        class="absolute inset-0 transition-opacity duration-700 motion-reduce:transition-none"
        :class="index === current ? 'opacity-100' : 'pointer-events-none opacity-0'"
      >
        <picture>
          <source
            v-if="slide.mobileImageUrl"
            media="(max-width: 639px)"
            :srcset="slide.mobileImageUrl"
          />
          <!-- Decorative: the slide's words are real text over it. -->
          <img
            :src="slide.imageUrl"
            alt=""
            draggable="false"
            :loading="index === 0 ? 'eager' : 'lazy'"
            :fetchpriority="index === 0 ? 'high' : undefined"
            class="h-full w-full object-cover"
          />
        </picture>

        <template v-if="slide.heading || slide.text || slide.buttonLabel">
          <div
            class="absolute inset-0 bg-gradient-to-t from-black/60 via-black/25 to-transparent sm:bg-gradient-to-r"
            aria-hidden="true"
          />
          <div
            data-slide-text
            class="absolute inset-x-0 bottom-0 mx-auto max-w-6xl px-4 pb-16 sm:top-0 sm:flex sm:flex-col sm:justify-center sm:pb-0"
          >
            <h2
              v-if="slide.heading"
              class="max-w-2xl text-3xl font-bold tracking-tight sm:text-5xl"
            >
              {{ slide.heading }}
            </h2>
            <p
              v-if="slide.text"
              class="mt-3 max-w-xl text-base whitespace-pre-line text-white/90 sm:text-lg"
            >
              {{ slide.text }}
            </p>
            <template v-if="slide.buttonLabel && slide.buttonUrl">
              <NuxtLink
                v-if="isInternal(slide.buttonUrl)"
                :to="slide.buttonUrl"
                class="mt-6 inline-block self-start rounded-md bg-white px-6 py-3 text-sm font-semibold text-primary-dark shadow-sm hover:bg-gray-50"
                >{{ slide.buttonLabel }}</NuxtLink
              >
              <a
                v-else
                :href="slide.buttonUrl"
                class="mt-6 inline-block self-start rounded-md bg-white px-6 py-3 text-sm font-semibold text-primary-dark shadow-sm hover:bg-gray-50"
                >{{ slide.buttonLabel }}</a
              >
            </template>
          </div>
        </template>
      </div>
    </div>

    <template v-if="many">
      <button
        type="button"
        aria-label="Previous slide"
        class="absolute top-1/2 left-3 hidden size-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/80 text-gray-900 shadow hover:bg-white sm:flex"
        @click="go(current - 1)"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          class="size-5"
        >
          <path stroke-linecap="round" stroke-linejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
        </svg>
      </button>
      <button
        type="button"
        aria-label="Next slide"
        class="absolute top-1/2 right-3 hidden size-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/80 text-gray-900 shadow hover:bg-white sm:flex"
        @click="go(current + 1)"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          class="size-5"
        >
          <path stroke-linecap="round" stroke-linejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
        </svg>
      </button>

      <div class="absolute inset-x-0 bottom-4 flex justify-center gap-2">
        <button
          v-for="(slide, index) in slides"
          :key="slide.id"
          type="button"
          :aria-label="`Go to slide ${index + 1}`"
          :aria-current="index === current ? 'true' : undefined"
          class="h-2.5 cursor-pointer rounded-full transition-all motion-reduce:transition-none"
          :class="index === current ? 'w-6 bg-white' : 'w-2.5 bg-white/50 hover:bg-white/80'"
          @click="go(index)"
        />
      </div>
    </template>
  </section>
</template>
