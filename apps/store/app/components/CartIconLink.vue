<script setup lang="ts">
// The header's cart link: a bag icon with the number of units in the cart.
// The count lives in useCart() and follows every cart change; it's loaded
// in the browser (a guest's cart is identified by a browser cookie) and
// again whenever signing in or out changes whose cart it is.
const { count, refreshCount } = useCart();
const { user } = useAuth();

onMounted(refreshCount);
watch(() => user.value?.id, refreshCount);

const label = computed(() => {
  if (count.value === null) return "Cart";
  return `Cart, ${count.value} ${count.value === 1 ? "item" : "items"}`;
});
</script>

<template>
  <NuxtLink
    to="/cart"
    :aria-label="label"
    title="Cart"
    class="relative rounded-md p-1 hover:text-primary"
  >
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      class="size-6"
    >
      <path
        stroke-linecap="round"
        stroke-linejoin="round"
        d="M15.75 10.5V6a3.75 3.75 0 1 0-7.5 0v4.5m11.356-1.993 1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 0 1-1.12-1.243l1.264-12A1.125 1.125 0 0 1 5.513 7.5h12.974c.576 0 1.059.435 1.119 1.007Z"
      />
    </svg>
    <span
      v-if="count !== null"
      data-cart-count
      aria-hidden="true"
      class="absolute -top-1.5 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DAA522] px-1 text-xs font-semibold text-gray-900"
      >{{ count > 99 ? "99+" : count }}</span
    >
  </NuxtLink>
</template>
