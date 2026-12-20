<script setup lang="ts">
const { contact: storeContact, whatsappUrl } = useStoreContact();
useSeoMeta({
  title: "Frequently asked questions",
  description:
    "Cash on delivery, delivery charges and times, ordering without an account, tracking, cancelling, returns and refunds at Kiranabar.",
});

/** An answer: plain text, with links to the pages that say more. */
type AnswerPart = string | { text: string; to: string };
type Topic = { id: string; title: string; questions: { question: string; answer: AnswerPart[] }[] };

const TOPICS = computed<Topic[]>(() => [
  {
    id: "ordering",
    title: "Ordering & payment",
    questions: [
      {
        question: "How do I pay?",
        answer: [
          "With cash on delivery: you pay the courier in cash when your order arrives. There's nothing to pay online.",
        ],
      },
      {
        question: "Do I need an account to order?",
        answer: [
          "No — you can check out as a guest with just your email and address. An account lets you see all your orders in one place and write reviews.",
        ],
      },
      {
        question: "Why did you call me after I ordered?",
        answer: [
          "We call new orders' mobile numbers to confirm them before sending them out. Returning customers with a good record are often confirmed straight away, without a call. Please keep your phone reachable so your order isn't held up.",
        ],
      },
      {
        question: "Can I save products for later?",
        answer: [
          "Yes — tap the heart on any product to add it to your ",
          { text: "wishlist", to: "/wishlist" },
          ", with or without an account.",
        ],
      },
    ],
  },
  {
    id: "delivery",
    title: "Delivery",
    questions: [
      {
        question: "How much is delivery, and how long does it take?",
        answer: [
          "Delivery is a flat rate per order, shown in your cart and at checkout, and usually takes 3–5 working days anywhere in Pakistan. See ",
          { text: "shipping & delivery", to: "/policies/shipping" },
          ".",
        ],
      },
      {
        question: "Do you deliver to my city?",
        answer: ["We deliver to every city in Pakistan. We don't deliver outside Pakistan yet."],
      },
    ],
  },
  {
    id: "your-order",
    title: "Your order",
    questions: [
      {
        question: "How do I track my order?",
        answer: [
          "Use ",
          { text: "Track order", to: "/track-order" },
          " with your order number and mobile number — no account needed. Signed in, you'll also find every order in ",
          { text: "My orders", to: "/orders" },
          ".",
        ],
      },
      {
        question: "Will I get updates about my order?",
        answer: [
          "Yes — we email you when your order is confirmed, shipped and delivered, and if it's cancelled.",
        ],
      },
      {
        question: "Can I cancel my order?",
        answer: [
          "Yes, until it ships — open the order and choose Cancel order, or ",
          { text: "contact us", to: "/contact" },
          ".",
        ],
      },
    ],
  },
  {
    id: "returns",
    title: "Returns & refunds",
    questions: [
      {
        question: "Can I return or exchange an item?",
        answer: [
          `Yes, within ${RETURN_DAYS} days of receiving it, if it's unused, with its tags and in its original packaging. Ask us first — see our `,
          { text: "returns & exchange policy", to: "/policies/returns" },
          ".",
        ],
      },
      {
        question: "How do I get a refund?",
        answer: [
          "Once your return is approved, we send the refund by bank transfer, JazzCash or Easypaisa. The account title and phone number must match the name and mobile number on your order.",
        ],
      },
    ],
  },
  {
    id: "help",
    title: "Reviews & help",
    questions: [
      {
        question: "Who can write reviews?",
        answer: [
          "Only customers who received the product — once your order is delivered, you can rate each item from your account. That way every review comes from a real buyer.",
        ],
      },
      {
        question: "How can I contact you?",
        answer: [
          `On WhatsApp or by phone at ${storeContact.value.phoneDisplay}, or by email — see our `,
          { text: "contact page", to: "/contact" },
          `. We're available ${storeContact.value.hours}.`,
        ],
      },
    ],
  },
]);

const answerText = (answer: AnswerPart[]) =>
  answer.map((part) => (typeof part === "string" ? part : part.text)).join("");

// Narrows the questions as the shopper types. Without JavaScript every
// question simply shows.
const query = ref("");
const visibleTopics = computed(() => {
  const words = query.value.trim().toLowerCase();
  if (!words) return TOPICS.value;
  const matches = (text: string) => text.toLowerCase().includes(words);
  return TOPICS.value
    .map((topic) => ({
      ...topic,
      // A topic's own name matching ("refunds") shows all of it.
      questions: matches(topic.title)
        ? topic.questions
        : topic.questions.filter((item) => matches(`${item.question} ${answerText(item.answer)}`)),
    }))
    .filter((topic) => topic.questions.length > 0);
});
const searching = computed(() => query.value.trim() !== "");
</script>

<template>
  <main>
    <section
      class="bg-gradient-to-br from-primary to-primary-dark px-4 py-14 text-center text-white sm:py-16"
    >
      <h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Frequently asked questions</h1>
      <p class="mt-3 text-white/90">Quick answers about ordering, delivery, returns and more.</p>
      <div class="mx-auto mt-8 max-w-xl">
        <label for="faq-search" class="sr-only">Search questions</label>
        <input
          id="faq-search"
          v-model="query"
          type="search"
          placeholder="Search questions, e.g. refund"
          class="block w-full rounded-md border-0 bg-white px-4 py-3 text-gray-900 shadow-sm placeholder:text-gray-400 focus:ring-2 focus:ring-white/60 focus:outline-none"
        />
      </div>
    </section>

    <div class="mx-auto max-w-3xl px-4 py-12">
      <nav v-if="!searching" aria-label="Topics" data-faq-topics>
        <ul class="flex flex-wrap justify-center gap-2">
          <li v-for="topic in TOPICS" :key="topic.id">
            <a
              :href="`#${topic.id}`"
              class="inline-block rounded-full border border-gray-300 bg-white px-4 py-1.5 text-sm font-medium text-gray-700 shadow-sm hover:border-primary hover:text-primary"
              >{{ topic.title }}</a
            >
          </li>
        </ul>
      </nav>

      <div class="space-y-12" :class="{ 'mt-10': !searching }">
        <section
          v-for="topic in visibleTopics"
          :id="topic.id"
          :key="topic.id"
          data-faq-topic
          class="scroll-mt-24"
        >
          <h2 class="text-xl font-bold tracking-tight text-gray-900">{{ topic.title }}</h2>
          <div class="mt-4 space-y-3">
            <details
              v-for="item in topic.questions"
              :key="item.question"
              :open="searching || undefined"
              class="group rounded-xl border border-gray-200 bg-white shadow-sm open:shadow-md"
            >
              <summary
                class="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-medium text-gray-900 [&::-webkit-details-marker]:hidden"
              >
                {{ item.question }}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  class="h-5 w-5 shrink-0 text-gray-400 transition-transform group-open:rotate-180"
                >
                  <path
                    fill-rule="evenodd"
                    d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
                    clip-rule="evenodd"
                  />
                </svg>
              </summary>
              <p class="px-5 pb-5 leading-relaxed text-gray-600">
                <template v-for="(part, i) in item.answer" :key="i">
                  <template v-if="typeof part === 'string'">{{ part }}</template>
                  <NuxtLink
                    v-else
                    :to="part.to"
                    class="font-medium text-primary hover:text-primary-dark hover:underline"
                    >{{ part.text }}</NuxtLink
                  >
                </template>
              </p>
            </details>
          </div>
        </section>
      </div>

      <div
        v-if="visibleTopics.length === 0"
        data-faq-empty
        class="rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center"
      >
        <p class="font-medium text-gray-900">No questions match “{{ query.trim() }}”.</p>
        <p class="mt-2 text-sm text-gray-600">
          Try other words, or
          <a
            :href="whatsappUrl()"
            target="_blank"
            rel="noopener"
            class="font-medium text-primary hover:underline"
            >ask us on WhatsApp</a
          >.
        </p>
      </div>

      <section
        data-faq-ask
        class="mt-16 rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-gray-200"
      >
        <h2 class="text-xl font-bold tracking-tight text-gray-900">Still have a question?</h2>
        <p class="mt-2 text-gray-600">
          A real person is happy to help on WhatsApp or phone, {{ storeContact.hours }}.
        </p>
        <div class="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
          <a
            :href="whatsappUrl()"
            target="_blank"
            rel="noopener"
            class="rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark"
            >Message us on WhatsApp</a
          >
          <NuxtLink to="/contact" class="text-sm font-semibold text-primary hover:underline"
            >Contact us</NuxtLink
          >
        </div>
      </section>
    </div>
  </main>
</template>
