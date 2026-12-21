<script setup lang="ts">
import { forgotPasswordSchema } from "@kiranabar/validation";

const { requestPasswordReset } = useAuth();

useSeoMeta({ title: "Forgot your password?", robots: "noindex" });

const email = ref("");
const emailError = ref<string | null>(null);
const formError = ref<string | null>(null);
const submitting = ref(false);
/** The address the link went to, once sent. */
const sentTo = ref<string | null>(null);

async function onSubmit() {
  formError.value = null;
  // The same schema the API validates with.
  const parsed = forgotPasswordSchema.safeParse({ email: email.value });
  if (!parsed.success) {
    emailError.value = parsed.error.issues[0]?.message ?? "Enter a valid email address";
    return;
  }
  emailError.value = null;

  submitting.value = true;
  try {
    await requestPasswordReset(parsed.data);
    sentTo.value = parsed.data.email;
  } catch (err) {
    formError.value = err instanceof Error ? err.message : "Something went wrong";
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <main class="mx-auto max-w-md px-4 py-10">
    <div class="rounded-xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
      <h1 class="text-2xl font-bold tracking-tight text-gray-900">Forgot your password?</h1>

      <!-- The same answer whether or not there's an account (the API's too). -->
      <div v-if="sentTo" role="status" class="mt-4 space-y-3 text-sm text-gray-700">
        <p>
          Check your email. If there's an account with this email,
          <strong class="font-semibold text-gray-900">{{ sentTo }}</strong
          >, we've sent it a link to choose a new password.
        </p>
        <p>The link works for 1 hour. Can't find it? Look in your spam folder.</p>
      </div>

      <template v-else>
        <p class="mt-1 text-sm text-gray-500">
          Enter your account's email and we'll send you a link to choose a new one.
        </p>
        <form class="mt-6 space-y-4" novalidate @submit.prevent="onSubmit">
          <label class="block text-sm font-medium text-gray-700">
            Email
            <span class="mt-1 block">
              <input
                v-model="email"
                type="email"
                autocomplete="email"
                :aria-invalid="emailError ? 'true' : undefined"
                :aria-describedby="emailError ? 'email-error' : undefined"
                class="block w-full rounded-md border bg-white px-3 py-2.5 text-sm text-gray-900 shadow-sm focus:ring-1 focus:outline-none"
                :class="
                  emailError
                    ? 'border-red-400 focus:border-red-500 focus:ring-red-500'
                    : 'border-gray-300 focus:border-indigo-500 focus:ring-indigo-500'
                "
              />
            </span>
            <span
              v-if="emailError"
              id="email-error"
              class="mt-1 block text-xs font-normal text-red-600"
              >{{ emailError }}</span
            >
          </label>

          <p v-if="formError" role="alert" class="rounded-md bg-red-50 p-3 text-sm text-red-700">
            {{ formError }}
          </p>

          <button
            type="submit"
            :disabled="submitting"
            class="w-full rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
          >
            Send reset link
          </button>
        </form>
      </template>

      <p class="mt-6 text-center text-sm text-gray-600">
        Remembered it?
        <NuxtLink to="/account" class="font-medium text-primary hover:text-primary-dark"
          >Back to sign in</NuxtLink
        >
      </p>
    </div>
  </main>
</template>
