/** Store-wide delivery and payment settings (`GET /settings/checkout`). Amounts are in the store currency. */
export interface CheckoutSettings {
  shippingFee: string;
  /** Orders with a subtotal at least this ship free; null means never. */
  freeShippingThreshold: string | null;
  /** Cash on delivery isn't offered above this order total; null means no limit. */
  cashOnDeliveryLimit: string | null;
}
