import { writeReviewSchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class WriteReviewDto extends createZodDto(writeReviewSchema) {}
