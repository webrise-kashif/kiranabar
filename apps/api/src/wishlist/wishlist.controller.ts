import { randomBytes } from "node:crypto";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { PublicUser, Wishlist } from "@kiranabar/types";
import type { Request, Response } from "express";
import {
  CurrentClientPlatform,
  type ClientPlatform,
} from "../auth/decorators/current-client-platform.decorator";
import { OptionalUser } from "../auth/decorators/optional-user.decorator";
import { Public } from "../auth/decorators/public.decorator";
import { OptionalJwtAuthGuard } from "../auth/guards/optional-jwt-auth.guard";
import type { CartOwner } from "../cart/cart-owner";
import {
  buildGuestCartCookieOptions,
  GUEST_CART_TOKEN_COOKIE,
  readGuestCartToken,
} from "../cart/guest-cart-cookie.util";
import { AppConfigService } from "../config/app-config.service";
import { AddWishlistItemDto } from "./dto/add-wishlist-item.dto";
import { WishlistService } from "./wishlist.service";

/**
 * Saved products, with or without an account -- the cart's model: the
 * owner is the signed-in user or the visitor's guest token (the cart's own
 * token, so one visitor has one identity), sent as a cookie by web clients
 * and as `X-Guest-Cart-Token` by mobile ones.
 */
@Controller("wishlist")
export class WishlistController {
  constructor(
    private readonly wishlistService: WishlistService,
    private readonly config: AppConfigService,
  ) {}

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Get()
  async getWishlist(
    @OptionalUser() user: PublicUser | undefined,
    @CurrentClientPlatform() platform: ClientPlatform,
    @Req() req: Request,
  ): Promise<Wishlist> {
    const owner = this.readOwner(user, req);
    return this.withGuestToken(await this.wishlistService.getWishlist(owner), owner, platform);
  }

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Post("items")
  @HttpCode(HttpStatus.CREATED)
  async addItem(
    @Body() dto: AddWishlistItemDto,
    @OptionalUser() user: PublicUser | undefined,
    @CurrentClientPlatform() platform: ClientPlatform,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Wishlist> {
    const owner = this.resolveOrCreateOwner(user, platform, req, res);
    const wishlist = await this.wishlistService.addItem(owner, dto.productId);
    return this.withGuestToken(wishlist, owner, platform);
  }

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Delete("items/:productId")
  async removeItem(
    @Param("productId") productId: string,
    @OptionalUser() user: PublicUser | undefined,
    @CurrentClientPlatform() platform: ClientPlatform,
    @Req() req: Request,
  ): Promise<Wishlist> {
    const owner = this.readOwner(user, req);
    const wishlist = await this.wishlistService.removeItem(owner, productId);
    return this.withGuestToken(wishlist, owner, platform);
  }

  /** For reads and removals: no guest token just means "nothing saved yet". */
  private readOwner(user: PublicUser | undefined, req: Request): CartOwner {
    return user ? { userId: user.id } : { guestToken: readGuestCartToken(req) };
  }

  /** Only saving may start a guest's identity, so only it issues a token. */
  private resolveOrCreateOwner(
    user: PublicUser | undefined,
    platform: ClientPlatform,
    req: Request,
    res: Response,
  ): CartOwner {
    if (user) {
      return { userId: user.id };
    }
    const existing = readGuestCartToken(req);
    if (existing) {
      return { guestToken: existing };
    }
    const token = randomBytes(16).toString("hex");
    if (platform === "web") {
      res.cookie(GUEST_CART_TOKEN_COOKIE, token, buildGuestCartCookieOptions(this.config));
    }
    return { guestToken: token };
  }

  private withGuestToken(wishlist: Wishlist, owner: CartOwner, platform: ClientPlatform): Wishlist {
    if (platform === "mobile" && !owner.userId && owner.guestToken) {
      return { ...wishlist, guestCartToken: owner.guestToken };
    }
    return wishlist;
  }
}
