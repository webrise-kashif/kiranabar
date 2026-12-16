import { reviewQuerySchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class ReviewQueryDto extends createZodDto(reviewQuerySchema) {}
