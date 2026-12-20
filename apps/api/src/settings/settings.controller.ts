import { Body, Controller, Delete, Get, NotFoundException, Param, Put } from "@nestjs/common";
import type {
  CheckoutSettings,
  EmailKind,
  EmailWordingSetting,
  StoreContact,
} from "@kiranabar/types";
import { emailKindSchema } from "@kiranabar/validation";
import { Public } from "../auth/decorators/public.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { CheckoutSettingsService } from "./checkout-settings.service";
import { EmailWordingDto } from "./dto/email-wording.dto";
import { CheckoutSettingsDto } from "./dto/checkout-settings.dto";
import { EmailWordingService } from "./email-wording.service";
import { StoreContactDto } from "./dto/store-contact.dto";
import { StoreContactService } from "./store-contact.service";

/** An email kind from the address; anything else isn't an email staff can change. */
function emailKind(kind: string): EmailKind {
  const parsed = emailKindSchema.safeParse(kind);
  if (!parsed.success) throw new NotFoundException("There's no customer email by that name");
  return parsed.data;
}

/**
 * Checkout settings are public to read (the store shows the delivery fee
 * and limits) and staff-only to change. Customer email wording is
 * staff-only both ways.
 */
@Controller("settings")
export class SettingsController {
  constructor(
    private readonly checkoutSettings: CheckoutSettingsService,
    private readonly emailWording: EmailWordingService,
    private readonly storeContact: StoreContactService,
  ) {}

  /** Public: the store shows them on every page. */
  @Public()
  @Get("contact")
  getContact(): Promise<StoreContact> {
    return this.storeContact.get();
  }

  @Roles("ADMIN", "SUPER_ADMIN")
  @Put("contact")
  updateContact(@Body() dto: StoreContactDto): Promise<StoreContact> {
    return this.storeContact.update(dto);
  }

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

  @Roles("ADMIN", "SUPER_ADMIN")
  @Get("emails")
  listEmails(): Promise<EmailWordingSetting[]> {
    return this.emailWording.list();
  }

  @Roles("ADMIN", "SUPER_ADMIN")
  @Put("emails/:kind")
  updateEmail(
    @Param("kind") kind: string,
    @Body() dto: EmailWordingDto,
  ): Promise<EmailWordingSetting> {
    return this.emailWording.update(emailKind(kind), dto);
  }

  /** Back to the default wording. */
  @Roles("ADMIN", "SUPER_ADMIN")
  @Delete("emails/:kind")
  resetEmail(@Param("kind") kind: string): Promise<EmailWordingSetting> {
    return this.emailWording.reset(emailKind(kind));
  }
}
