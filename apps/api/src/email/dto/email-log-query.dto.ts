import { emailLogQuerySchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class EmailLogQueryDto extends createZodDto(emailLogQuerySchema) {}
