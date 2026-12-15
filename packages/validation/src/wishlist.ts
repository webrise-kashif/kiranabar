import { z } from "zod";

/** `POST /wishlist/items` -- a whole product; a wishlist doesn't pin variants. */
export const addWishlistItemSchema = z.object({
  productId: z.string().uuid(),
});
export type AddWishlistItemInput = z.infer<typeof addWishlistItemSchema>;
