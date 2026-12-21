<script setup lang="ts">
import { passwordSchema } from "@kiranabar/validation";

const route = useRoute();
const { resetPassword } = useAuth();

// The link's token is private: never in search, never sent on as a referrer.
useSeoMeta({ title: "Choose a new password", robots: "noindex", referrer: "no-referrer" });

const token = computed(() =>
  typeof route.query.token === "string" && route.query.token ? route.query.token : null,
);

const password = ref("");
const showPassword = ref(false);
const passwordError = ref<string | null>(null);
const formError = ref<string | null>(null);
const submitting = ref(false);
const done = ref(false);

async function onSubmit() {
  if (!token.value) return;
  formError.value = null;
  // The same rules as registering (and the API).
  const parsed = passwordSchema.safeParse(password.value);
  if (!parsed.success) {
    passwordError.value = parsed.error.issues[0]?.message ?? "Choose a longer password";
    return;
  }
  passwordError.value = null;

  submitting.value = true;
  try {
    await resetPassword({ token: token.value, password: parsed.data });
    password.value = "";
    done.value = true;
  } catch (err) {
    // The API's message is written for shoppers ("This reset link has expired...").
    formError.value = err instanceof Error ? err.message : "Something went wrong";
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <main class="mx-auto max-w-md px-4 py-10">
    <div class="rounded-xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
      <h1 class="text-2xl font-bold tracking-tight text-gray-900">Choose a new password</h1>

      <div v-if="done" role="status" class="mt-4 space-y-4 text-sm text-gray-700">
        <p>
          Your password has been changed. For your safety, you've been signed out everywhere — sign
          in with your new password.
        </p>
        <NuxtLink
          to="/account"
          class="inline-block rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark"
          >Sign in</NuxtLink
        >
      </div>

      <div v-else-if="!token" class="mt-4 space-y-3 text-sm text-gray-700">
        <p>This reset link is incomplete. Open it straight from the email, or get a new one.</p>
        <NuxtLink to="/forgot-password" class="font-medium text-primary hover:text-primary-dark"
          >Get a new link</NuxtLink
        >
      </div>

      <form v-else class="mt-6 space-y-4" novalidate @submit.prevent="onSubmit">
        <div>
          <label for="new-password" class="block text-sm font-medium text-gray-700"
            >New password</label
          >
          <div class="relative mt-1">
            <input
              id="new-password"
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="new-password"
              :aria-invalid="passwordError ? 'true' : undefined"
              :aria-describedby="passwordError ? 'password-error' : 'password-hint'"
              class="block w-full rounded-md border bg-white px-3 py-2.5 pr-16 text-sm text-gray-900 shadow-sm focus:ring-1 focus:outline-none"
              :class="
                passwordError
                  ? 'border-red-400 focus:border-red-500 focus:ring-red-500'
                  : 'border-gray-300 focus:border-indigo-500 focus:ring-indigo-500'
              "
            />
            <button
              type="button"
              aria-controls="new-password"
              :aria-pressed="showPassword ? 'true' : 'false'"
              :aria-label="showPassword ? 'Hide password' : 'Show password'"
              class="absolute inset-y-0 right-0 px-3 text-xs font-medium text-gray-500 hover:text-gray-900"
              @click="showPassword = !showPassword"
            >
              {{ showPassword ? "Hide" : "Show" }}
            </button>
          </div>
          <span v-if="passwordError" id="password-error" class="mt-1 block text-xs text-red-600">{{
            passwordError
          }}</span>
          <span v-else id="password-hint" class="mt-1 block text-xs text-gray-500"
            >At least 8 characters.</span
          >
        </div>

        <div v-if="formError" role="alert" class="rounded-md bg-red-50 p-3 text-sm text-red-700">
          <p>{{ formError }}</p>
          <NuxtLink
            to="/forgot-password"
            class="mt-2 inline-block font-medium text-red-800 underline hover:text-red-900"
            >Get a new link</NuxtLink
          >
        </div>

        <button
          type="submit"
          :disabled="submitting"
          class="w-full rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
        >
          Save new password
        </button>
      </form>
    </div>
  </main>
</template>
