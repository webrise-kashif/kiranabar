<script setup lang="ts">
const { contact: storeContact, whatsappUrl } = useStoreContact();
useSeoMeta({
  title: "Contact us",
  description: () =>
    `Contact ${SITE_NAME} on WhatsApp, by phone or email. ${storeContact.value.hours}.`,
});

// Opens WhatsApp with the message already typed. Without JavaScript the
// form itself goes to WhatsApp instead.
const message = ref("");
function sendOnWhatsapp() {
  window.open(whatsappUrl(message.value.trim() || undefined), "_blank", "noopener");
}

const QUICK_ANSWERS = [
  {
    title: "Track your order",
    text: "See where it is with your order number and mobile number.",
    to: "/track-order",
  },
  { title: "Delivery", text: "Charges, delivery times and where we deliver.", to: "/faq#delivery" },
  {
    title: "Returns & refunds",
    text: "How to return or exchange an item and get your money back.",
    to: "/faq#returns",
  },
  { title: "All questions", text: "Every answer in one place.", to: "/faq" },
];
</script>

<template>
  <main>
    <section
      data-contact-hero
      class="bg-gradient-to-br from-primary to-primary-dark px-4 py-14 text-center text-white sm:py-16"
    >
      <h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Contact us</h1>
      <p class="mx-auto mt-3 max-w-xl text-white/90">
        Questions about a product or an order? We're happy to help — WhatsApp is the quickest.
      </p>
    </section>

    <div class="mx-auto max-w-6xl space-y-16 px-4 py-12">
      <div class="grid gap-8 lg:grid-cols-5">
        <section
          class="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-200 sm:p-8 lg:col-span-3"
        >
          <h2 class="text-xl font-bold tracking-tight text-gray-900">Write to us on WhatsApp</h2>
          <p class="mt-2 text-sm text-gray-600">
            Type your question and we'll open WhatsApp with it ready to send. If it's about an
            order, include your order number.
          </p>
          <form
            data-whatsapp-form
            :action="whatsappUrl()"
            method="get"
            target="_blank"
            class="mt-6"
            @submit.prevent="sendOnWhatsapp"
          >
            <label for="contact-message" class="block text-sm font-medium text-gray-700"
              >Your message</label
            >
            <textarea
              id="contact-message"
              v-model="message"
              name="text"
              rows="6"
              placeholder="Hi, I have a question about…"
              class="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              class="mt-4 inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark"
            >
              <BenefitIcon name="chat" class="h-5 w-5" />
              Send on WhatsApp
            </button>
          </form>
        </section>

        <ul class="space-y-3 lg:col-span-2">
          <li
            data-contact-method
            class="flex gap-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-200"
          >
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
            >
              <BenefitIcon name="chat" class="h-5 w-5" />
            </span>
            <div>
              <h2 class="text-sm font-semibold text-gray-900">WhatsApp</h2>
              <a
                :href="whatsappUrl()"
                target="_blank"
                rel="noopener"
                class="mt-1 block text-sm font-medium text-primary hover:text-primary-dark"
                >Message us on WhatsApp</a
              >
            </div>
          </li>
          <li
            data-contact-method
            class="flex gap-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-200"
          >
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
            >
              <BenefitIcon name="phone" class="h-5 w-5" />
            </span>
            <div>
              <h2 class="text-sm font-semibold text-gray-900">Phone</h2>
              <a
                :href="`tel:${storeContact.phone}`"
                class="mt-1 block font-medium text-primary hover:text-primary-dark"
                >{{ storeContact.phoneDisplay }}</a
              >
            </div>
          </li>
          <li
            data-contact-method
            class="flex gap-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-200"
          >
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
            >
              <BenefitIcon name="email" class="h-5 w-5" />
            </span>
            <div class="min-w-0">
              <h2 class="text-sm font-semibold text-gray-900">Email</h2>
              <a
                :href="`mailto:${storeContact.email}`"
                class="mt-1 block font-medium break-all text-primary hover:text-primary-dark"
                >{{ storeContact.email }}</a
              >
            </div>
          </li>
          <li
            data-contact-method
            class="flex gap-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-200"
          >
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
            >
              <BenefitIcon name="clock" class="h-5 w-5" />
            </span>
            <div>
              <h2 class="text-sm font-semibold text-gray-900">Hours</h2>
              <p class="mt-1 text-sm text-gray-700">{{ storeContact.hours }}</p>
            </div>
          </li>
          <li
            data-contact-method
            class="flex gap-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-200"
          >
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
            >
              <BenefitIcon name="track" class="h-5 w-5" />
            </span>
            <div>
              <h2 class="text-sm font-semibold text-gray-900">Location</h2>
              <p class="mt-1 text-sm text-gray-700">{{ storeContact.location }}</p>
            </div>
          </li>
        </ul>
      </div>

      <section data-quick-answers>
        <h2 class="text-2xl font-bold tracking-tight text-gray-900">Quick answers</h2>
        <p class="mt-2 text-gray-600">Your question may already be answered here.</p>
        <ul class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <li v-for="answer in QUICK_ANSWERS" :key="answer.to">
            <NuxtLink
              :to="answer.to"
              class="block h-full rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-200 transition hover:shadow-md hover:ring-primary"
            >
              <h3 class="font-semibold text-gray-900">{{ answer.title }}</h3>
              <p class="mt-1 text-sm text-gray-600">{{ answer.text }}</p>
            </NuxtLink>
          </li>
        </ul>
      </section>
    </div>
  </main>
</template>
