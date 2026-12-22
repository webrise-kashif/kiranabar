import type { ProductRating } from "./review";

/** Mirrors Prisma's `ProductStatus` and `CollectionStatus` enums (identical values, kept separate -- see docs/database.md). */
export type ProductStatus = "DRAFT" | "ACTIVE" | "ARCHIVED";
export type CollectionStatus = "DRAFT" | "ACTIVE" | "ARCHIVED";

export interface CollectionSummary {
  id: string;
  name: string;
  slug: string;
}

export interface Collection extends CollectionSummary {
  description: string | null;
  status: CollectionStatus;
  parentId: string | null;
  /** Shown on the store's collection tiles; null when the collection has none. */
  imageUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A collection with its direct children loaded -- one level, not a full recursive tree (see docs/database.md). */
export interface CollectionWithChildren extends Collection {
  children: Collection[];
}

export interface ProductImage {
  id: string;
  url: string;
  altText: string | null;
  position: number;
  isPrimary: boolean;
  /** Set for a variant-specific photo; null for the product's general gallery. */
  variantId: string | null;
}

export interface ProductInventory {
  quantityAvailable: number;
  quantityReserved: number;
  /** Required by the inventory adjustment endpoint's optimistic-concurrency check. */
  version: number;
}

/**
 * Optional, additive sub-resource of Product -- a product may have zero or
 * more variants (color, size, etc.), each independently priced and
 * stocked. Product itself keeps its own price/sku/status/inventory
 * unchanged. See docs/database.md's "Product variants".
 */
export interface ProductVariant {
  id: string;
  productId: string;
  sku: string;
  price: string;
  salePrice: string | null;
  currency: string;
  /** e.g. `{ color: "Red", size: "M" }`. */
  attributes: Record<string, string>;
  status: ProductStatus;
  images: ProductImage[];
  inventory: ProductInventory | null;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sku: string;
  /**
   * Decimal values serialize as strings, never numbers -- avoids any
   * floating-point representation of money anywhere on the wire. Parse
   * with a decimal library on the client if arithmetic is needed.
   */
  price: string;
  salePrice: string | null;
  currency: string;
  status: ProductStatus;
  collectionId: string | null;
  collection: CollectionSummary | null;
  images: ProductImage[];
  /** A YouTube link or an uploaded MP4/WebM; shown first, before the photos. */
  videoUrl: string | null;
  inventory: ProductInventory | null;
  /** Always an array, even for a product with no variants. */
  variants: ProductVariant[];
  /** From the product's visible reviews. */
  rating: ProductRating;
  /** Staff only (the admin's lists): stock on sale, against the warning level. */
  stock?: ProductStock;
  createdAt: string;
  updatedAt: string;
}

/**
 * Units on sale and how that compares with the staff's low-stock level. A
 * product with on-sale variants is counted by them (its own stock is
 * unused): LOW if any is at the level or below, OUT if all are sold out.
 */
export interface ProductStock {
  available: number;
  level: "OK" | "LOW" | "OUT";
}

/**
 * One product as `GET /products/:idOrSlug` returns it: the product plus a
 * recent-sales count, which list endpoints leave out (it's an extra query).
 */
export interface ProductDetail extends Product {
  /** Units in orders placed in the last 24 hours, cancelled orders excluded. */
  soldLast24Hours: number;
}

/** What `POST /uploads/images` returns: where the stored image can be read. */
export interface UploadedImage {
  url: string;
}

/** What `POST /uploads/videos` returns: where the stored video can be played. */
export interface UploadedVideo {
  url: string;
}
