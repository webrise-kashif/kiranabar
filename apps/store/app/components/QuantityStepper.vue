<script setup lang="ts">
/** − [n] + : a quantity between 1 and `max` (what's in stock). */
const props = defineProps<{ modelValue: number; max: number }>();
const emit = defineEmits<{ "update:modelValue": [value: number] }>();

const upper = computed(() => Math.max(props.max, 1));

function clamp(value: number): number {
  const whole = Number.isFinite(value) ? Math.trunc(value) : 1;
  return Math.min(Math.max(whole, 1), upper.value);
}

function set(value: number) {
  emit("update:modelValue", clamp(value));
}

function onTyped(event: Event) {
  const input = event.target as HTMLInputElement;
  const value = clamp(Number(input.value));
  emit("update:modelValue", value);
  // Show the clamped value even when it equals the current one (no re-render).
  input.value = String(value);
}
</script>

<template>
  <div
    class="inline-flex h-11 items-stretch overflow-hidden rounded-full border border-gray-300 bg-white text-gray-900"
  >
    <button
      type="button"
      aria-label="Decrease quantity"
      class="w-11 cursor-pointer text-lg hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-gray-300"
      :disabled="modelValue <= 1"
      @click="set(modelValue - 1)"
    >
      −
    </button>
    <input
      :value="modelValue"
      type="number"
      inputmode="numeric"
      min="1"
      :max="upper"
      aria-label="Quantity"
      class="w-12 [appearance:textfield] border-x border-gray-300 text-center text-sm focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      @change="onTyped"
    />
    <button
      type="button"
      aria-label="Increase quantity"
      class="w-11 cursor-pointer text-lg hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-gray-300"
      :disabled="modelValue >= upper"
      @click="set(modelValue + 1)"
    >
      +
    </button>
  </div>
</template>
