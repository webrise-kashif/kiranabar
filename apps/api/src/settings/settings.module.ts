import { Module } from "@nestjs/common";
import { CheckoutSettingsService } from "./checkout-settings.service";
import { EmailWordingService } from "./email-wording.service";
import { SettingsController } from "./settings.controller";

@Module({
  controllers: [SettingsController],
  providers: [CheckoutSettingsService, EmailWordingService],
  exports: [CheckoutSettingsService, EmailWordingService],
})
export class SettingsModule {}
