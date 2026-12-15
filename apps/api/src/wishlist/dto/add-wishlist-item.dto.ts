import { addWishlistItemSchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class AddWishlistItemDto extends createZodDto(addWishlistItemSchema) {}
