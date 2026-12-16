import { moderateReviewSchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class ModerateReviewDto extends createZodDto(moderateReviewSchema) {}
