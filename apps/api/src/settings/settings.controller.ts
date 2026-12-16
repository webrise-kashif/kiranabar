import { Body, Controller, Get, Put } from "@nestjs/common";
import type { CheckoutSettings } from "@kiranabar/types";
import { Public } from "../auth/decorators/public.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { CheckoutSettingsService } from "./checkout-settings.service";
import { CheckoutSettingsDto } from "./dto/checkout-settings.dto";

/** Public to read (the store shows the delivery fee and limits); staff-only to change. */
@Controller("settings")
export class SettingsController {
  constructor(private readonly checkoutSettings: CheckoutSettingsService) {}

  @Public()
  @Get("checkout")
  getCheckout(): Promise<CheckoutSettings> {
    return this.checkoutSettings.get();
  }

  @Roles("ADMIN", "SUPER_ADMIN")
  @Put("checkout")
  updateCheckout(@Body() dto: CheckoutSettingsDto): Promise<CheckoutSettings> {
    return this.checkoutSettings.update(dto);
  }
}
