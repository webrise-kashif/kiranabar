import { createSlideSchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class CreateSlideDto extends createZodDto(createSlideSchema) {}
