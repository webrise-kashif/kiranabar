import { trackOrderSchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class TrackOrderDto extends createZodDto(trackOrderSchema) {}
