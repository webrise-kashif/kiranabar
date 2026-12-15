import { collectionQuerySchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class CollectionQueryDto extends createZodDto(collectionQuerySchema) {}
