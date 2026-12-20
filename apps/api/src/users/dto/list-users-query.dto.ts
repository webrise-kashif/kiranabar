import { listUsersQuerySchema } from "@kiranabar/validation";
import { createZodDto } from "nestjs-zod";

export class ListUsersQueryDto extends createZodDto(listUsersQuerySchema) {}
