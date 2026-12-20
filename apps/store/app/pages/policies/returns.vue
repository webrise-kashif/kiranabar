<script setup lang="ts">
const { contact: storeContact, whatsappUrl } = useStoreContact();
// The essentials, before the full policy below.
const GLANCE = [
  { icon: "clock", label: "Return window", value: `${RETURN_DAYS} days` },
  { icon: "returns", label: "Condition", value: "Unused, with tags" },
  { icon: "cash", label: "Refunds by", value: "Bank, JazzCash or Easypaisa" },
] as const;

// A return, in the order it happens -- only what the policy below says.
const STEPS = [
  {
    title: "Ask us first",
    text: `Within ${RETURN_DAYS} days of receiving it, tell us your order number, the item, and whether you'd like a refund or an exchange.`,
  },
  {
    title: "We check your request",
    text: "If it's accepted, we send you instructions on how and where to send it.",
  },
  {
    title: "Send it back",
    text: "Unused, with its tags, in its original packaging.",
  },
  {
    title: "Get your refund or exchange",
    text: "Once we've received and checked it, we let you know and send your refund or exchange.",
  },
];

useSeoMeta({
  title: "Returns & exchange policy",
  description: `Return or exchange an item within ${RETURN_DAYS} days of receiving it. How to ask, what's eligible, and how refunds are paid.`,
});
</script>

<template>
  <main>
    <section
      data-policy-hero
      class="bg-gradient-to-br from-primary to-primary-dark px-4 py-14 text-center text-white sm:py-16"
    >
      <h1 class="text-3xl font-bold tracking-tight sm:text-4xl">Returns &amp; exchange policy</h1>
      <p class="mx-auto mt-3 max-w-xl text-white/90">
        Return or exchange unused items within {{ RETURN_DAYS }} days of receiving them.
      </p>
      <p class="mt-3 text-sm text-white/75">Last updated {{ POLICIES_UPDATED }}</p>
    </section>

    <div class="mx-auto max-w-4xl space-y-12 px-4 py-12">
      <dl data-glance class="grid gap-4 sm:grid-cols-3">
        <div
          v-for="item in GLANCE"
          :key="item.label"
          class="flex items-center gap-4 rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-200"
        >
          <span
            class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
          >
            <BenefitIcon :name="item.icon" class="h-6 w-6" />
          </span>
          <div>
            <dt class="text-xs font-semibold tracking-wider text-gray-500 uppercase">
              {{ item.label }}
            </dt>
            <dd class="mt-0.5 font-bold text-gray-900">{{ item.value }}</dd>
          </div>
        </div>
      </dl>

      <section>
        <h2 class="text-2xl font-bold tracking-tight text-gray-900">How returns work</h2>
        <ol data-return-steps class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <li
            v-for="(step, n) in STEPS"
            :key="step.title"
            class="rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-200"
          >
            <span
              class="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-sm font-bold text-white"
              >{{ n + 1 }}</span
            >
            <h3 class="mt-3 font-semibold text-gray-900">{{ step.title }}</h3>
            <p class="mt-1 text-sm leading-relaxed text-gray-600">{{ step.text }}</p>
          </li>
        </ol>
      </section>

      <!-- The policy in full: plain h2/p/ul, styled here like the other policy pages. -->
      <article
        class="rounded-2xl bg-white p-6 text-gray-700 shadow-sm ring-1 ring-gray-200 sm:p-10 [&_a]:font-medium [&_a]:text-primary [&_a:hover]:text-primary-dark [&_a:hover]:underline [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-gray-900 [&_li]:mt-1.5 [&_p]:mt-3 [&_p]:leading-relaxed [&_p:first-child]:mt-0 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5"
      >
        <p>
          We have a {{ RETURN_DAYS }}-day return policy: you can ask to return or exchange an item
          within {{ RETURN_DAYS }} days of receiving it.
        </p>

        <h2>Which items can be returned</h2>
        <p>
          To be eligible for a return or exchange, your item must be in the same condition that you
          received it: unworn or unused, with its tags, and in its original packaging. You'll also
          need the receipt or proof of purchase, such as your order number.
        </p>

        <h2>How to return or exchange an item</h2>
        <ul>
          <li>
            Contact us within {{ RETURN_DAYS }} days of receiving your order, with your order
            number, the item, and whether you'd like a refund or an exchange:
            <a :href="whatsappUrl()">WhatsApp</a>, <a :href="`tel:${storeContact.phone}`">call</a>
            {{ storeContact.phoneDisplay }}, or email
            <a :href="`mailto:${storeContact.email}`">{{ storeContact.email }}</a
            >.
          </li>
          <li>
            If your return is accepted, we'll send you a return shipping label, as well as
            instructions on how and where to send your package.
          </li>
          <li>Items sent back to us without first requesting a return will not be accepted.</li>
        </ul>

        <h2>Courier charges</h2>
        <p>You pay the courier charges for returns and exchanges.</p>

        <h2>Refunds</h2>
        <p>
          Once we've received and checked your return, we'll let you know whether your refund is
          approved. Because orders are paid in cash on delivery, we send refunds by bank transfer,
          JazzCash or Easypaisa — whichever you choose. The account title and phone number must
          match the name and mobile number on your order.
        </p>

        <h2>Questions</h2>
        <p>
          Get in touch any time on our <NuxtLink to="/contact">contact page</NuxtLink>. We're
          available {{ storeContact.hours }}.
        </p>
      </article>

      <section
        data-return-help
        class="rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-gray-200"
      >
        <h2 class="text-xl font-bold tracking-tight text-gray-900">Want to return something?</h2>
        <p class="mt-2 text-gray-600">
          Message us with your order number and we'll take it from there,
          {{ storeContact.hours }}.
        </p>
        <div class="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
          <a
            :href="whatsappUrl('Hi, I\'d like to return an item from order #')"
            target="_blank"
            rel="noopener"
            class="rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark"
            >Start a return on WhatsApp</a
          >
          <NuxtLink to="/faq#returns" class="text-sm font-semibold text-primary hover:underline"
            >Returns questions</NuxtLink
          >
          <NuxtLink to="/contact" class="text-sm font-semibold text-primary hover:underline"
            >Contact us</NuxtLink
          >
        </div>
      </section>
    </div>
  </main>
</template>
