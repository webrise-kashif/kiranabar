import { updateCollectionSchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class UpdateCollectionDto extends createZodDto(updateCollectionSchema) {}
