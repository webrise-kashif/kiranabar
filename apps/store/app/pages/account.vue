<script setup lang="ts">
import type { Order, OrderStatus } from "@kiranabar/types";
import { loginSchema, registerSchema } from "@kiranabar/validation";

const route = useRoute();
const { user, login, register, logout, fetchCurrentUser } = useAuth();
const { listOrders } = useOrders();

// Session state is fetched in the browser only -- see pages/cart.vue.
const { status: authStatus } = useAsyncData("account-auth", fetchCurrentUser, {
  server: false,
  lazy: true,
});

type Mode = "login" | "register";
type Field = "email" | "password";

const mode = ref<Mode>("login");
const email = ref("");
const password = ref("");
const fieldErrors = ref<Partial<Record<Field, string>>>({});
const formError = ref<string | null>(null);
const submitting = ref(false);

// A shopper's own page: nothing for search engines (robots.txt says so too).
useSeoMeta({
  title: () =>
    user.value ? "My account" : mode.value === "login" ? "Sign in" : "Create an account",
  robots: "noindex",
});
const showPassword = ref(false);

// The signed-in page shows the latest few orders. Loaded whenever someone
// signs in (here, or from the header), in the browser like the session.
const RECENT_ORDERS = 3;
const recentOrders = ref<Order[] | null>(null);
const recentOrdersError = ref(false);

watch(
  user,
  async (signedIn) => {
    recentOrders.value = null;
    recentOrdersError.value = false;
    if (!signedIn) return;
    try {
      recentOrders.value = (await listOrders(1, RECENT_ORDERS)).items;
    } catch {
      recentOrdersError.value = true;
    }
  },
  { immediate: true },
);

const STATUS_TONES: Record<OrderStatus, string> = {
  PLACED: "bg-blue-50 text-blue-700",
  CONFIRMED: "bg-indigo-50 text-indigo-700",
  SHIPPED: "bg-purple-50 text-purple-700",
  DELIVERED: "bg-green-50 text-green-700",
  CANCELLED: "bg-gray-100 text-gray-600",
  RETURNED: "bg-red-50 text-red-700",
};

const BENEFITS = [
  "Track your orders and their delivery",
  "Keep your wishlist on every device",
  "Review the products you've bought",
];

const ACCOUNT_LINKS = [
  { to: "/orders", title: "My orders", text: "Track, view or cancel an order", icon: "box" },
  { to: "/wishlist", title: "Wishlist", text: "Products you've saved for later", icon: "heart" },
  { to: "/products", title: "Continue shopping", text: "See what's new in the store", icon: "bag" },
] as const;

/**
 * Where to go after signing in (?redirect=/checkout). Internal paths only --
 * "//evil.example" and "https://..." would make this an open redirect.
 */
function safeRedirect(target: unknown): string | null {
  if (typeof target !== "string") return null;
  return target.startsWith("/") && !target.startsWith("//") && !target.startsWith("/\\")
    ? target
    : null;
}

function setMode(next: Mode) {
  mode.value = next;
  fieldErrors.value = {};
  formError.value = null;
}

async function onSubmit() {
  formError.value = null;

  // The same schemas the API validates with. Registration holds a new
  // password to the length rules; sign-in only requires one.
  const schema = mode.value === "login" ? loginSchema : registerSchema;
  const parsed = schema.safeParse({ email: email.value, password: password.value });
  if (!parsed.success) {
    const errors: Partial<Record<Field, string>> = {};
    for (const issue of parsed.error.issues) {
      errors[issue.path[0] as Field] ??= issue.message;
    }
    fieldErrors.value = errors;
    return;
  }
  fieldErrors.value = {};

  submitting.value = true;
  try {
    if (mode.value === "login") {
      await login(parsed.data);
    } else {
      await register(parsed.data);
    }
    password.value = "";
    const target = safeRedirect(route.query.redirect);
    if (target) {
      await navigateTo(target);
    }
  } catch (err) {
    // The API's message is written for shoppers ("Invalid email or password").
    formError.value = err instanceof Error ? err.message : "Something went wrong";
  } finally {
    submitting.value = false;
  }
}

async function onLogout() {
  await logout();
  mode.value = "login";
}

const inputClass =
  "block w-full rounded-md border bg-white px-3 py-2.5 text-sm text-gray-900 shadow-sm focus:ring-1 focus:outline-none";
function inputState(field: Field) {
  return fieldErrors.value[field]
    ? "border-red-400 focus:border-red-500 focus:ring-red-500"
    : "border-gray-300 focus:border-indigo-500 focus:ring-indigo-500";
}
</script>

<template>
  <main class="mx-auto max-w-5xl px-4 py-10">
    <p v-if="authStatus !== 'success' && !user" class="py-16 text-center text-gray-500">Loading…</p>

    <!-- Signed in: the shopper's own corner of the store. -->
    <div v-else-if="user" class="space-y-6">
      <div
        class="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
      >
        <div class="flex items-center gap-4">
          <span
            aria-hidden="true"
            class="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary uppercase"
            >{{ user.email.charAt(0) }}</span
          >
          <div>
            <h1 class="text-2xl font-bold tracking-tight text-gray-900">My account</h1>
            <p class="text-sm text-gray-700">{{ user.email }}</p>
            <p class="text-xs text-gray-500">
              Customer since {{ formatOrderDate(user.createdAt) }}
            </p>
          </div>
        </div>
        <button
          type="button"
          data-log-out
          class="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50"
          @click="onLogout"
        >
          Log out
        </button>
      </div>

      <div class="grid gap-6 md:grid-cols-3">
        <section class="rounded-xl border border-gray-200 bg-white p-6 shadow-sm md:col-span-2">
          <div class="flex items-baseline justify-between gap-4">
            <h2 class="text-lg font-semibold text-gray-900">Recent orders</h2>
            <NuxtLink
              v-if="recentOrders?.length"
              to="/orders"
              data-all-orders
              class="text-sm font-medium text-primary hover:text-primary-dark"
              >View all orders</NuxtLink
            >
          </div>

          <p v-if="recentOrdersError" role="alert" class="mt-4 text-sm text-red-700">
            We couldn't load your recent orders.
          </p>
          <p v-else-if="!recentOrders" class="mt-4 text-sm text-gray-500">Loading your orders…</p>
          <div
            v-else-if="recentOrders.length === 0"
            class="mt-4 rounded-lg bg-gray-50 p-6 text-center"
          >
            <p class="text-sm text-gray-600">You haven't placed any orders yet.</p>
            <NuxtLink
              to="/products"
              data-start-shopping
              class="mt-3 inline-block rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark"
              >Start shopping</NuxtLink
            >
          </div>
          <ul v-else class="mt-4 divide-y divide-gray-100">
            <li v-for="order in recentOrders" :key="order.id">
              <NuxtLink
                :to="`/orders/${order.id}`"
                data-recent-order
                class="-mx-3 flex items-center justify-between gap-4 rounded-md px-3 py-3 hover:bg-gray-50"
              >
                <span>
                  <span class="block text-sm font-medium text-gray-900">{{
                    orderReference(order.id)
                  }}</span>
                  <span class="block text-xs text-gray-500">{{
                    formatOrderDate(order.createdAt)
                  }}</span>
                </span>
                <span class="flex items-center gap-4">
                  <span
                    class="rounded-full px-2.5 py-0.5 text-xs font-medium"
                    :class="STATUS_TONES[order.status]"
                    >{{ statusLabel(order.status) }}</span
                  >
                  <span class="w-24 text-right text-sm font-semibold text-gray-900">{{
                    formatMoney(order.total, order.currency)
                  }}</span>
                </span>
              </NuxtLink>
            </li>
          </ul>
        </section>

        <nav aria-label="Account" data-account-links class="space-y-3">
          <NuxtLink
            v-for="link in ACCOUNT_LINKS"
            :key="link.to"
            :to="link.to"
            class="flex items-center gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm hover:border-primary/40 hover:bg-primary/5"
          >
            <span
              aria-hidden="true"
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"
            >
              <svg
                v-if="link.icon === 'box'"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                class="h-5 w-5"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z"
                />
              </svg>
              <svg
                v-else-if="link.icon === 'heart'"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                class="h-5 w-5"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z"
                />
              </svg>
              <svg
                v-else
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                class="h-5 w-5"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M15.75 10.5V6a3.75 3.75 0 1 0-7.5 0v4.5m11.356-1.993 1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 0 1-1.12-1.243l1.264-12A1.125 1.125 0 0 1 5.513 7.5h12.974c.576 0 1.059.435 1.119 1.007ZM8.625 10.5a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm7.5 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z"
                />
              </svg>
            </span>
            <span>
              <span data-link-title class="block text-sm font-semibold text-gray-900">{{
                link.title
              }}</span>
              <span class="block text-xs text-gray-500">{{ link.text }}</span>
            </span>
          </NuxtLink>
        </nav>
      </div>
    </div>

    <!-- Signed out: sign in or create an account, with why it's worth it. -->
    <div v-else class="grid items-start gap-8 md:grid-cols-2">
      <div class="rounded-xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
        <div
          role="tablist"
          aria-label="Account"
          class="grid grid-cols-2 gap-1 rounded-lg bg-gray-100 p-1"
        >
          <button
            v-for="option in [
              { value: 'login', label: 'Sign in' },
              { value: 'register', label: 'Create account' },
            ] as const"
            :key="option.value"
            type="button"
            role="tab"
            :aria-selected="mode === option.value ? 'true' : 'false'"
            class="rounded-md px-3 py-2 text-sm font-medium transition-colors"
            :class="
              mode === option.value
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            "
            @click="setMode(option.value)"
          >
            {{ option.label }}
          </button>
        </div>

        <h1 class="mt-6 text-2xl font-bold tracking-tight text-gray-900">
          {{ mode === "login" ? "Sign in" : "Create an account" }}
        </h1>
        <p class="mt-1 text-sm text-gray-500">
          {{
            mode === "login"
              ? "Welcome back to Kiranabar."
              : "It takes a minute — just an email and a password."
          }}
        </p>

        <form class="mt-6 space-y-4" novalidate @submit.prevent="onSubmit">
          <label class="block text-sm font-medium text-gray-700">
            Email
            <span class="mt-1 block">
              <input
                v-model="email"
                type="email"
                autocomplete="email"
                :aria-invalid="fieldErrors.email ? 'true' : undefined"
                :aria-describedby="fieldErrors.email ? 'email-error' : undefined"
                :class="[inputClass, inputState('email')]"
              />
            </span>
            <span
              v-if="fieldErrors.email"
              id="email-error"
              class="mt-1 block text-xs font-normal text-red-600"
              >{{ fieldErrors.email }}</span
            >
          </label>

          <div>
            <div class="flex items-baseline justify-between gap-4">
              <label for="account-password" class="block text-sm font-medium text-gray-700"
                >Password</label
              >
              <NuxtLink
                v-if="mode === 'login'"
                to="/forgot-password"
                class="text-sm font-medium text-primary hover:text-primary-dark"
                >Forgot password?</NuxtLink
              >
            </div>
            <div class="relative mt-1">
              <input
                id="account-password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
                :aria-invalid="fieldErrors.password ? 'true' : undefined"
                :aria-describedby="fieldErrors.password ? 'password-error' : undefined"
                :class="[inputClass, inputState('password'), 'pr-16']"
              />
              <button
                type="button"
                aria-controls="account-password"
                :aria-pressed="showPassword ? 'true' : 'false'"
                :aria-label="showPassword ? 'Hide password' : 'Show password'"
                class="absolute inset-y-0 right-0 px-3 text-xs font-medium text-gray-500 hover:text-gray-900"
                @click="showPassword = !showPassword"
              >
                {{ showPassword ? "Hide" : "Show" }}
              </button>
            </div>
            <span
              v-if="fieldErrors.password"
              id="password-error"
              class="mt-1 block text-xs font-normal text-red-600"
              >{{ fieldErrors.password }}</span
            >
            <span v-else-if="mode === 'register'" class="mt-1 block text-xs text-gray-500"
              >At least 8 characters.</span
            >
          </div>

          <p v-if="formError" role="alert" class="rounded-md bg-red-50 p-3 text-sm text-red-700">
            {{ formError }}
          </p>

          <button
            type="submit"
            :disabled="submitting"
            class="w-full rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
          >
            {{ mode === "login" ? "Sign in" : "Create account" }}
          </button>
        </form>
      </div>

      <aside data-account-benefits class="rounded-xl bg-primary/5 p-6 sm:p-8">
        <h2 class="text-lg font-semibold text-gray-900">Why have an account?</h2>
        <ul class="mt-4 space-y-3">
          <li
            v-for="benefit in BENEFITS"
            :key="benefit"
            class="flex items-start gap-3 text-sm text-gray-700"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="currentColor"
              class="mt-0.5 h-4 w-4 shrink-0 text-primary"
            >
              <path
                fill-rule="evenodd"
                d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.05-.143Z"
                clip-rule="evenodd"
              />
            </svg>
            {{ benefit }}
          </li>
        </ul>
        <p class="mt-6 border-t border-primary/10 pt-4 text-sm text-gray-600">
          Just shopping? You don't need an account — you can check out as a guest.
        </p>
      </aside>
    </div>
  </main>
</template>
