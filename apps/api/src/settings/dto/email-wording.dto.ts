import { emailWordingSchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class EmailWordingDto extends createZodDto(emailWordingSchema) {}
