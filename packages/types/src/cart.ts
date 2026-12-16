import type { Product, ProductStatus } from "./product";

/** The subset of Product needed to render a cart line item. */
export interface CartItemProduct {
  id: string;
  name: string;
  slug: string;
  price: string;
  salePrice: string | null;
  currency: string;
  status: ProductStatus;
  image: string | null;
}

/** The subset of ProductVariant needed to render a cart line item, when one is selected. */
export interface CartItemVariant {
  id: string;
  sku: string;
  attributes: Record<string, string>;
  price: string;
  salePrice: string | null;
  status: ProductStatus;
}

export interface CartItem {
  productId: string;
  product: CartItemProduct;
  /** Set when this line pins a specific variant of the product. */
  variantId: string | null;
  variant: CartItemVariant | null;
  quantity: number;
  /** `variant?.salePrice ?? variant?.price ?? product.salePrice ?? product.price` at read time -- a cart always reflects the current price, never a snapshot. */
  unitPrice: string;
  lineTotal: string;
}

export interface Cart {
  /** null when no cart row exists yet -- an empty guest cart that's never had an item added. */
  id: string | null;
  items: CartItem[];
  subtotal: string;
  /** The delivery charge checkout would add right now: "0.00" when delivery is free. */
  shippingFee: string;
  /** subtotal + shippingFee. */
  total: string;
  /** Orders with a subtotal at least this ship free; null when there's no free delivery. */
  freeShippingThreshold: string | null;
  currency: string;
  /**
   * Only for a guest on a mobile client (`X-Client-Platform: mobile`), which
   * has no cookie jar: the token identifying this guest cart, to store and
   * send back as the `X-Guest-Cart-Token` header. Web clients never get it
   * here -- theirs stays in the httpOnly `guest_cart_token` cookie.
   */
  guestCartToken?: string;
}

/** One saved product. Only products still on sale (ACTIVE) are listed. */
export interface WishlistItem {
  product: Product;
  addedAt: string;
}

/** `GET /wishlist`: the caller's saved products, most recently added first. */
export interface Wishlist {
  items: WishlistItem[];
  /**
   * Only for a mobile guest (no cookie jar): the guest token to send back as
   * `X-Guest-Cart-Token` -- the same token as the cart's, one per visitor.
   */
  guestCartToken?: string;
}
