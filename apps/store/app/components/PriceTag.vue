<script setup lang="ts">
/** A price, or a sale price next to the struck-through original. */
withDefaults(
  defineProps<{
    price: string;
    salePrice: string | null;
    currency: string;
    size?: "sm" | "md" | "lg";
    /** Struck-through original before the sale price (product cards) instead of after. */
    originalFirst?: boolean;
  }>(),
  { size: "sm", originalFirst: false },
);
</script>

<template>
  <span :class="{ sm: 'text-sm', md: 'text-base', lg: 'text-2xl' }[size]">
    <span v-if="salePrice" class="inline-flex items-baseline gap-2">
      <s
        v-if="originalFirst"
        class="font-normal text-gray-500"
        :class="size === 'lg' ? 'text-lg' : ''"
        >{{ formatMoney(price, currency) }}</s
      >
      <span class="text-red-600" :class="size === 'md' ? 'font-normal' : 'font-semibold'">{{
        formatMoney(salePrice, currency)
      }}</span>
      <s
        v-if="!originalFirst"
        class="font-normal text-gray-500"
        :class="size === 'lg' ? 'text-lg' : ''"
        >{{ formatMoney(price, currency) }}</s
      >
    </span>
    <span v-else class="text-gray-900" :class="size === 'md' ? 'font-normal' : 'font-semibold'">{{
      formatMoney(price, currency)
    }}</span>
  </span>
</template>
