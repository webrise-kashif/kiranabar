import { checkoutSettingsSchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class CheckoutSettingsDto extends createZodDto(checkoutSettingsSchema) {}
