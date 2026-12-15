import { createCollectionSchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class CreateCollectionDto extends createZodDto(createCollectionSchema) {}
