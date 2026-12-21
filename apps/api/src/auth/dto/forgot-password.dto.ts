import { forgotPasswordSchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class ForgotPasswordDto extends createZodDto(forgotPasswordSchema) {}
