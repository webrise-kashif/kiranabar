import { resetPasswordSchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class ResetPasswordDto extends createZodDto(resetPasswordSchema) {}
