import { Module } from "@nestjs/common";
import { CheckoutSettingsService } from "./checkout-settings.service";
import { SettingsController } from "./settings.controller";

@Module({
  controllers: [SettingsController],
  providers: [CheckoutSettingsService],
  exports: [CheckoutSettingsService],
})
export class SettingsModule {}
