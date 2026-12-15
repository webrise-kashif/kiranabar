import { updateSlideSchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class UpdateSlideDto extends createZodDto(updateSlideSchema) {}
