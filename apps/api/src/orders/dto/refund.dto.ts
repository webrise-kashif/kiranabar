import { refundSchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class RefundDto extends createZodDto(refundSchema) {}
