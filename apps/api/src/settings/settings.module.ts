import { Module } from "@nestjs/common";
import { CheckoutSettingsService } from "./checkout-settings.service";
import { EmailWordingService } from "./email-wording.service";
import { StoreContactService } from "./store-contact.service";
import { SettingsController } from "./settings.controller";

@Module({
  controllers: [SettingsController],
  providers: [CheckoutSettingsService, EmailWordingService, StoreContactService],
  exports: [CheckoutSettingsService, EmailWordingService, StoreContactService],
})
export class SettingsModule {}
