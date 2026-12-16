import { adminReviewQuerySchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class AdminReviewQueryDto extends createZodDto(adminReviewQuerySchema) {}
