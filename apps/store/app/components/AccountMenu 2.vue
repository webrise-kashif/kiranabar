<script setup lang="ts">
// The header's person icon: a Sign in link for a visitor; for someone signed
// in, a button opening a small menu with their account and orders.
const { user } = useAuth();
const route = useRoute();

const open = ref(false);
const root = ref<HTMLElement | null>(null);
const button = ref<HTMLButtonElement | null>(null);

function close({ focusButton = false } = {}) {
  open.value = false;
  if (focusButton) button.value?.focus();
}

function closeOnOutsideClick(event: MouseEvent) {
  if (open.value && !root.value?.contains(event.target as Node)) close();
}

onMounted(() => document.addEventListener("click", closeOnOutsideClick));
onBeforeUnmount(() => document.removeEventListener("click", closeOnOutsideClick));
// Following a link in the menu (or signing out) closes it.
watch(
  () => route.fullPath,
  () => close(),
);
watch(user, () => close());

const linkClass = "block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 hover:text-primary";
</script>

<template>
  <NuxtLink
    v-if="!user"
    to="/account"
    aria-label="Sign in"
    title="Sign in"
    class="rounded-md p-1 hover:text-primary"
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
        d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z"
      />
    </svg>
  </NuxtLink>

  <div v-else ref="root" class="relative" @keydown.esc="close({ focusButton: true })">
    <button
      ref="button"
      type="button"
      aria-label="Account"
      title="Account"
      aria-controls="account-menu"
      :aria-expanded="open"
      class="flex cursor-pointer rounded-md p-1 hover:text-primary"
      @click="open = !open"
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
          d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z"
        />
      </svg>
    </button>

    <div
      v-if="open"
      id="account-menu"
      class="absolute right-0 z-20 mt-2 w-56 rounded-md border border-gray-200 bg-white py-1 shadow-lg"
    >
      <p class="truncate border-b border-gray-100 px-4 py-2 text-xs text-gray-500">
        {{ user.email }}
      </p>
      <NuxtLink to="/account" :class="linkClass">My account</NuxtLink>
      <NuxtLink to="/orders" :class="linkClass">My orders</NuxtLink>
    </div>
  </div>
</template>
