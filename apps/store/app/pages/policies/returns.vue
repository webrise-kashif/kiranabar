<script setup lang="ts">
useSeoMeta({
  title: "Returns & exchange policy",
  description: `Return or exchange an item within ${RETURN_DAYS} days of receiving it. How to ask, what's eligible, and how refunds are paid.`,
});
</script>

<template>
  <PolicyLayout title="Returns & exchange policy" :updated="POLICIES_UPDATED">
    <p>
      We have a {{ RETURN_DAYS }}-day return policy: you can ask to return or exchange an item
      within {{ RETURN_DAYS }} days of receiving it.
    </p>

    <h2>Which items can be returned</h2>
    <p>
      To be eligible for a return or exchange, your item must be in the same condition that you
      received it: unworn or unused, with its tags, and in its original packaging. You'll also need
      the receipt or proof of purchase, such as your order number.
    </p>

    <h2>How to return or exchange an item</h2>
    <ul>
      <li>
        Contact us within {{ RETURN_DAYS }} days of receiving your order, with your order number,
        the item, and whether you'd like a refund or an exchange:
        <a :href="whatsappUrl()">WhatsApp</a>, <a :href="`tel:${STORE_CONTACT.phone}`">call</a>
        {{ STORE_CONTACT.phoneDisplay }}, or email
        <a :href="`mailto:${STORE_CONTACT.email}`">{{ STORE_CONTACT.email }}</a
        >.
      </li>
      <li>
        If your return is accepted, we'll send you a return shipping label, as well as instructions
        on how and where to send your package.
      </li>
      <li>Items sent back to us without first requesting a return will not be accepted.</li>
    </ul>

    <h2>Courier charges</h2>
    <p>You pay the courier charges for returns and exchanges.</p>

    <h2>Refunds</h2>
    <p>
      Once we've received and checked your return, we'll let you know whether your refund is
      approved. Because orders are paid in cash on delivery, we send refunds by bank transfer,
      JazzCash or Easypaisa — whichever you choose. The account title and phone number must match
      the name and mobile number on your order.
    </p>

    <h2>Questions</h2>
    <p>
      Get in touch any time on our <NuxtLink to="/contact">contact page</NuxtLink>. We're available
      {{ STORE_CONTACT.hours }}.
    </p>
  </PolicyLayout>
</template>
