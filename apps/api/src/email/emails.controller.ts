import { Controller, Get, Param, Query } from "@nestjs/common";
import type { EmailLogDetail, EmailLogEntry, PaginatedResult } from "@kiranabar/types";
import { Roles } from "../auth/decorators/roles.decorator";
import { EmailLogQueryDto } from "./dto/email-log-query.dto";
import { EmailLogService } from "./email-log.service";

/** Staff-only: every email the store tried to send, and how it went. */
@Controller("emails")
export class EmailsController {
  constructor(private readonly emailLog: EmailLogService) {}

  @Roles("ADMIN", "SUPER_ADMIN")
  @Get()
  list(@Query() query: EmailLogQueryDto): Promise<PaginatedResult<EmailLogEntry>> {
    return this.emailLog.list(query);
  }

  @Roles("ADMIN", "SUPER_ADMIN")
  @Get(":id")
  get(@Param("id") id: string): Promise<EmailLogDetail> {
    return this.emailLog.get(id);
  }
}
