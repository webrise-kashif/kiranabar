import type { Product } from "@kiranabar/types";
import type { MaybeRefOrGetter } from "vue";

/**
 * Choosing what to buy and adding it to the cart: shared by the product
 * page and the listing's quick view and Add to cart button, so they agree
 * on which variant is priced, what's in stock, and what gets sent.
 */
export function useProductPurchase(source: MaybeRefOrGetter<Product | null | undefined>) {
  const product = computed(() => toValue(source) ?? null);
  const { addItem } = useCart();

  // The API only returns ACTIVE variants to shoppers, so every one is choosable.
  const variants = computed(() => product.value?.variants ?? []);
  const selectedVariantId = ref<string | null>(null);
  const selectedVariant = computed(
    () => variants.value.find((variant) => variant.id === selectedVariantId.value) ?? null,
  );
  const needsVariant = computed(() => variants.value.length > 0 && !selectedVariant.value);

  /** What the shopper is about to buy: the chosen variant, else the product itself. */
  const priced = computed(() => selectedVariant.value ?? product.value);

  const available = computed(() => priced.value?.inventory?.quantityAvailable ?? 0);
  const canAdd = computed(() => !needsVariant.value && available.value > 0);
  const quantity = ref(1);

  const adding = ref(false);
  const added = ref(false);
  const addError = ref<string | null>(null);

  async function addToCart() {
    if (!product.value || !canAdd.value) {
      return;
    }

    adding.value = true;
    added.value = false;
    addError.value = null;
    try {
      await addItem({
        productId: product.value.id,
        ...(selectedVariant.value ? { variantId: selectedVariant.value.id } : {}),
        quantity: quantity.value,
      });
      added.value = true;
    } catch (error) {
      // The API's message is written for shoppers (e.g. the stock limit).
      addError.value = error instanceof Error ? error.message : "Couldn't add to cart";
    } finally {
      adding.value = false;
    }
  }

  watch(selectedVariantId, () => {
    quantity.value = 1;
    added.value = false;
    addError.value = null;
  });

  return {
    variants,
    selectedVariantId,
    selectedVariant,
    needsVariant,
    priced,
    available,
    canAdd,
    quantity,
    adding,
    added,
    addError,
    addToCart,
  };
}
