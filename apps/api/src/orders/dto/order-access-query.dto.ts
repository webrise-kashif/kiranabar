import { orderAccessQuerySchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class OrderAccessQueryDto extends createZodDto(orderAccessQuerySchema) {}
