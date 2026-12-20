import { storeContactSchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class StoreContactDto extends createZodDto(storeContactSchema) {}
