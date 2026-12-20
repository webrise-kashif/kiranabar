import { Module } from "@nestjs/common";
import { EmailLogService } from "./email-log.service";
import { EmailService } from "./email.service";
import { EmailsController } from "./emails.controller";

@Module({
  controllers: [EmailsController],
  providers: [EmailService, EmailLogService],
  exports: [EmailService, EmailLogService],
})
export class EmailModule {}
