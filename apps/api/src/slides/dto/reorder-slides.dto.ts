import { reorderSlidesSchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class ReorderSlidesDto extends createZodDto(reorderSlidesSchema) {}
