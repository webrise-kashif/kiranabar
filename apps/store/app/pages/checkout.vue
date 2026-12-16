<script setup lang="ts">
import { checkoutSchema } from "@kiranabar/validation";
import { emptyAddress, type AddressField, type AddressForm } from "~/utils/address-form";

// A shopper's own page: nothing for search engines (robots.txt says so too).
useSeoMeta({ title: "Checkout", robots: "noindex" });

const route = useRoute();
const { user, fetchCurrentUser } = useAuth();
const { getCart } = useCart();
const { placeOrder } = useOrders();
const savedDetails = useSavedCheckoutDetails();

// Everything here belongs to the browser's session (account or guest cart
// cookie), so it's fetched in the browser only (server: false) -- a
// server-side render's fetch wouldn't carry those cookies. See pages/cart.vue.
useAsyncData("checkout-auth", fetchCurrentUser, { server: false, lazy: true });

const {
  data: cart,
  error: cartError,
  refresh: reloadCart,
} = useAsyncData("checkout-cart", getCart, { server: false, lazy: true });

// Signing in from the header on this page moves the guest cart into the
// account's (the API merges them), so show the merged cart.
watch(user, (now, before) => {
  if (Boolean(now) !== Boolean(before)) {
    void reloadCart();
  }
});

const email = ref("");
const delivery = ref<AddressForm>(emptyAddress());
/** Ticked: the bill goes to the delivery address, and no billing form is shown. */
const billingSameAsDelivery = ref(true);
const billing = ref<AddressForm>(emptyAddress());

const emailError = ref<string | null>(null);
const deliveryErrors = ref<Partial<Record<AddressField, string>>>({});
const billingErrors = ref<Partial<Record<AddressField, string>>>({});
/** "Save this information for next time" -- guests only, kept in this browser. */
const saveForNextTime = ref(false);

// Browser storage only exists in the browser, so fill in saved details once
// mounted (the form itself only shows once the cart has loaded there anyway).
onMounted(() => {
  const saved = savedDetails.load();
  if (!saved) return;
  const { email: savedEmail, billing: savedBilling, ...savedDelivery } = saved;
  if (savedEmail !== undefined) email.value = savedEmail;
  delivery.value = { ...emptyAddress(), ...savedDelivery };
  if (savedBilling) {
    billingSameAsDelivery.value = false;
    billing.value = { ...emptyAddress(), ...savedBilling };
  }
  saveForNextTime.value = true;
});
const placing = ref(false);
const placeError = ref<string | null>(null);

const EMAIL_MISSING = "Enter your email so we can send you order updates";

async function submit() {
  placeError.value = null;
  const guest = !user.value;

  // The same schema the API validates with, so messages match exactly.
  // Blank optional fields are dropped by the schema itself.
  const parsed = checkoutSchema.safeParse({
    ...(guest && email.value.trim() ? { email: email.value } : {}),
    paymentMethod: "CASH_ON_DELIVERY",
    shippingAddress: delivery.value,
    ...(billingSameAsDelivery.value ? {} : { billingAddress: billing.value }),
  });

  // The API needs a guest's email but can't express that in the shared
  // schema (it depends on whether the shopper is signed in), so check here.
  emailError.value = guest && !email.value.trim() ? EMAIL_MISSING : null;
  const deliveryIssues: Partial<Record<AddressField, string>> = {};
  const billingIssues: Partial<Record<AddressField, string>> = {};
  for (const issue of parsed.error?.issues ?? []) {
    const [section, key] = issue.path as [string, AddressField];
    if (section === "email") emailError.value ??= issue.message;
    if (section === "shippingAddress") deliveryIssues[key] ??= issue.message;
    if (section === "billingAddress") billingIssues[key] ??= issue.message;
  }
  deliveryErrors.value = deliveryIssues;
  billingErrors.value = billingIssues;
  if (!parsed.success || emailError.value) {
    return;
  }

  placing.value = true;
  try {
    const order = await placeOrder(parsed.data);
    // Only a placed order's details are worth keeping; unticking forgets them.
    if (guest) {
      if (saveForNextTime.value) {
        savedDetails.save({
          email: email.value,
          ...delivery.value,
          ...(billingSameAsDelivery.value ? {} : { billing: { ...billing.value } }),
        });
      } else {
        savedDetails.forget();
      }
    }
    // ?placed=1 tells the order page to thank the shopper; a guest's
    // ?token= is the only way to open their order again.
    await navigateTo({
      path: `/orders/${order.id}`,
      query: order.accessToken ? { placed: "1", token: order.accessToken } : { placed: "1" },
    });
  } catch (err) {
    // The API's message is written for shoppers (e.g. stock changed, or the
    // cash-on-delivery limit).
    placeError.value = err instanceof Error ? err.message : "Couldn't place your order";
  } finally {
    placing.value = false;
  }
}
</script>

<template>
  <main class="mx-auto max-w-5xl px-4 py-8">
    <h1 class="mb-6 text-2xl font-bold tracking-tight text-gray-900">Checkout</h1>

    <p v-if="cartError" role="alert" class="rounded-md bg-red-50 p-4 text-sm text-red-700">
      Sorry, we couldn't load your cart. Please try again.
    </p>

    <p v-else-if="!cart" class="py-16 text-center text-gray-500">Loading your cart…</p>

    <div v-else-if="cart.items.length === 0" class="py-16 text-center">
      <p class="text-gray-500">Your cart is empty.</p>
      <NuxtLink to="/" class="mt-4 inline-block text-sm font-medium text-primary hover:underline">
        Continue shopping
      </NuxtLink>
    </div>

    <div v-else class="grid gap-8 md:grid-cols-5">
      <form class="space-y-6 md:col-span-3" novalidate @submit.prevent="submit">
        <section class="space-y-4 rounded-lg border border-gray-200 bg-white p-6">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h2 class="text-lg font-semibold text-gray-900">Contact</h2>
            <p v-if="!user" class="text-sm text-gray-500">
              Have an account?
              <NuxtLink
                :to="{ path: '/account', query: { redirect: route.path } }"
                class="font-medium text-primary hover:text-primary-dark"
                >Sign in</NuxtLink
              >
            </p>
          </div>

          <p v-if="user" class="text-sm text-gray-700">Signed in as {{ user.email }}</p>
          <label v-else class="block text-sm font-medium text-gray-700">
            Email
            <input
              v-model="email"
              type="email"
              autocomplete="email"
              :aria-invalid="emailError ? 'true' : undefined"
              :aria-describedby="emailError ? 'email-error' : undefined"
              class="mt-1 block w-full rounded-md border bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:ring-1 focus:outline-none"
              :class="
                emailError
                  ? 'border-red-400 focus:border-red-500 focus:ring-red-500'
                  : 'border-gray-300 focus:border-indigo-500 focus:ring-indigo-500'
              "
            />
            <span
              v-if="emailError"
              id="email-error"
              class="mt-1 block text-xs font-normal text-red-600"
              >{{ emailError }}</span
            >
            <span v-else class="mt-1 block text-xs font-normal text-gray-500"
              >We'll send your order updates here.</span
            >
          </label>
        </section>

        <section class="space-y-4 rounded-lg border border-gray-200 bg-white p-6">
          <h2 class="text-lg font-semibold text-gray-900">Delivery address</h2>

          <AddressFields
            v-model="delivery"
            id-prefix="delivery"
            :errors="deliveryErrors"
            with-phone
          />

          <label v-if="!user" class="flex items-start gap-3 text-sm text-gray-700">
            <input
              v-model="saveForNextTime"
              type="checkbox"
              class="mt-0.5 h-4 w-4 rounded border-gray-300 accent-primary"
            />
            <span>
              Save this information for next time
              <span class="block text-xs text-gray-500"
                >Kept on this device only. Untick it to forget your details.</span
              >
            </span>
          </label>
        </section>

        <section class="space-y-4 rounded-lg border border-gray-200 bg-white p-6">
          <h2 class="text-lg font-semibold text-gray-900">Billing address</h2>
          <label class="flex items-start gap-3 text-sm text-gray-700">
            <input
              v-model="billingSameAsDelivery"
              type="checkbox"
              class="mt-0.5 h-4 w-4 rounded border-gray-300 accent-primary"
            />
            Billing address is the same as delivery
          </label>
          <div v-if="!billingSameAsDelivery" data-billing-address>
            <AddressFields
              v-model="billing"
              id-prefix="billing"
              :errors="billingErrors"
              with-phone
              phone-optional
            />
          </div>
        </section>

        <section
          data-delivery-method
          class="space-y-3 rounded-lg border border-gray-200 bg-white p-6"
        >
          <h2 class="text-lg font-semibold text-gray-900">Delivery</h2>
          <!-- The one method for now; its price is the cart's delivery fee (store settings). -->
          <label
            class="flex cursor-pointer items-start gap-3 rounded-md border border-primary bg-primary/5 p-4"
          >
            <input
              type="radio"
              name="deliveryMethod"
              value="FLAT_RATE"
              checked
              class="mt-1 accent-primary"
            />
            <span class="flex-1">
              <span class="block text-sm font-semibold text-gray-900">Flat rate</span>
              <span class="block text-sm text-gray-600">Delivered in 3–5 working days.</span>
            </span>
            <span data-delivery-price class="text-sm font-semibold text-gray-900">{{
              Number(cart.shippingFee) === 0 ? "Free" : formatMoney(cart.shippingFee, cart.currency)
            }}</span>
          </label>
        </section>

        <section data-payment class="space-y-3 rounded-lg border border-gray-200 bg-white p-6">
          <h2 class="text-lg font-semibold text-gray-900">Payment</h2>
          <label
            class="flex cursor-pointer items-start gap-3 rounded-md border border-primary bg-primary/5 p-4"
          >
            <input
              type="radio"
              name="paymentMethod"
              value="CASH_ON_DELIVERY"
              checked
              class="mt-1 accent-primary"
            />
            <span>
              <span class="block text-sm font-semibold text-gray-900">Cash on delivery</span>
              <span class="block text-sm text-gray-600">Pay in cash when your order arrives.</span>
            </span>
          </label>
        </section>

        <p v-if="placeError" role="alert" class="rounded-md bg-red-50 p-3 text-sm text-red-700">
          {{ placeError }}
        </p>

        <button
          type="submit"
          :disabled="placing"
          class="w-full rounded-md bg-primary px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
        >
          {{ placing ? "Placing order…" : "Place order" }}
        </button>
        <p data-agreement class="text-center text-xs text-gray-500">
          By placing your order, you agree to our
          <NuxtLink to="/policies/terms" class="text-primary hover:underline"
            >Terms &amp; conditions</NuxtLink
          >
          and
          <NuxtLink to="/policies/returns" class="text-primary hover:underline"
            >Returns &amp; exchange policy</NuxtLink
          >.
        </p>
      </form>

      <section
        data-order-summary
        class="h-fit rounded-lg border border-gray-200 bg-white p-6 md:col-span-2"
      >
        <h2 class="text-lg font-semibold text-gray-900">Order summary</h2>
        <ul class="mt-4 divide-y divide-gray-200">
          <li
            v-for="item in cart.items"
            :key="`${item.productId}:${item.variantId ?? ''}`"
            class="flex justify-between gap-4 py-3 text-sm"
          >
            <span class="text-gray-700">
              {{ item.product.name }}
              <span v-if="item.variant" class="text-gray-500">
                ({{ describeVariant(item.variant.attributes) }})
              </span>
              × {{ item.quantity }}
            </span>
            <span class="font-medium whitespace-nowrap text-gray-900">{{
              formatMoney(item.lineTotal, cart.currency)
            }}</span>
          </li>
        </ul>
        <dl class="mt-4 space-y-2 border-t border-gray-200 pt-4 text-sm">
          <div class="flex justify-between">
            <dt class="text-gray-600">Subtotal</dt>
            <dd data-subtotal class="text-gray-900">
              {{ formatMoney(cart.subtotal, cart.currency) }}
            </dd>
          </div>
          <div class="flex justify-between">
            <dt class="text-gray-600">Delivery</dt>
            <dd data-shipping-fee class="text-gray-900">
              {{
                Number(cart.shippingFee) === 0
                  ? "Free"
                  : formatMoney(cart.shippingFee, cart.currency)
              }}
            </dd>
          </div>
          <div class="flex justify-between border-t border-gray-200 pt-2">
            <dt class="font-semibold text-gray-900">Total</dt>
            <dd data-total class="text-lg font-semibold text-gray-900">
              {{ formatMoney(cart.total, cart.currency) }}
            </dd>
          </div>
        </dl>
        <p v-if="cart.freeShippingThreshold" class="mt-3 text-xs text-gray-500">
          Free delivery on orders of
          {{ formatMoney(cart.freeShippingThreshold, cart.currency) }} or more.
        </p>
      </section>
    </div>
  </main>
</template>
