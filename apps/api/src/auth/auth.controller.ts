import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import type { PublicUser } from "@kiranabar/types";
import type { Request, Response } from "express";
import { CartService } from "../cart/cart.service";
import { WishlistService } from "../wishlist/wishlist.service";
import { AppConfigService } from "../config/app-config.service";
import { GUEST_CART_TOKEN_COOKIE, readGuestCartToken } from "../cart/guest-cart-cookie.util";
import { AuthService, type AuthSession } from "./auth.service";
import {
  authCookieNames,
  buildAccessTokenCookieOptions,
  buildRefreshTokenCookieOptions,
  clientAppOf,
} from "./cookie.util";
import {
  CurrentClientPlatform,
  type ClientPlatform,
} from "./decorators/current-client-platform.decorator";
import { CurrentUser } from "./decorators/current-user.decorator";
import { Public } from "./decorators/public.decorator";
import { ForgotPasswordDto } from "./dto/forgot-password.dto";
import { LoginDto } from "./dto/login.dto";
import { RefreshDto } from "./dto/refresh.dto";
import { RegisterDto } from "./dto/register.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { PasswordResetService } from "./password-reset.service";

interface AuthResponseBody {
  user: PublicUser;
  accessToken?: string;
  refreshToken?: string;
}

@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly passwordReset: PasswordResetService,
    private readonly cartService: CartService,
    private readonly wishlistService: WishlistService,
    private readonly config: AppConfigService,
  ) {}

  @Public()
  @Post("register")
  @HttpCode(HttpStatus.CREATED)
  async register(
    @Body() dto: RegisterDto,
    @CurrentClientPlatform() platform: ClientPlatform,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseBody> {
    const session = await this.authService.register(dto.email, dto.password);
    await this.mergeGuestCart(req, res, session.user.id);
    return this.respondWithSession(session, platform, req, res);
  }

  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @CurrentClientPlatform() platform: ClientPlatform,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseBody> {
    const session = await this.authService.login(dto.email, dto.password);
    await this.mergeGuestCart(req, res, session.user.id);
    return this.respondWithSession(session, platform, req, res);
  }

  @Public()
  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Body() dto: RefreshDto,
    @Req() req: Request,
    @CurrentClientPlatform() platform: ClientPlatform,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseBody> {
    const presented = this.extractRefreshToken(req, dto);

    if (!presented) {
      throw new UnauthorizedException("Refresh token is required");
    }

    const session = await this.authService.refresh(presented);
    return this.respondWithSession(session, platform, req, res);
  }

  /**
   * Deliberately not behind JwtAuthGuard -- "log me out" must succeed even
   * if the access token has already expired. Only the refresh token
   * matters for identifying which session to revoke, and this is
   * idempotent: it always returns success, even if there was nothing to
   * revoke.
   */
  @Public()
  @Post("logout")
  @HttpCode(HttpStatus.OK)
  async logout(
    @Body() dto: RefreshDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ success: true }> {
    const presented = this.extractRefreshToken(req, dto);
    await this.authService.logout(presented);

    // Only this app's cookies: the other app stays signed in.
    const names = authCookieNames(clientAppOf(req));
    res.clearCookie(names.access, { path: "/" });
    res.clearCookie(names.refresh, { path: "/api/v1/auth" });

    return { success: true };
  }

  /**
   * Emails a reset link if the email has an account. The answer is the same
   * either way, so the form can't be used to find out who has an account.
   */
  @Public()
  @Post("forgot-password")
  @HttpCode(HttpStatus.OK)
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<{ success: true }> {
    await this.passwordReset.request(dto.email);
    return { success: true };
  }

  /** Sets a new password from the emailed link; the customer then signs in with it. */
  @Public()
  @Post("reset-password")
  @HttpCode(HttpStatus.OK)
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<{ success: true }> {
    await this.passwordReset.reset(dto.token, dto.password);
    return { success: true };
  }

  @Get("me")
  me(@CurrentUser() user: PublicUser): { user: PublicUser } {
    return { user };
  }

  private extractRefreshToken(req: Request, dto: RefreshDto): string | undefined {
    return req.cookies?.[authCookieNames(clientAppOf(req)).refresh] ?? dto.refreshToken;
  }

  /**
   * Folds a guest's cart and wishlist (if any) into the now-authenticated
   * user's. See CartService/WishlistService. The guest token -- one per
   * visitor, shared by both -- comes from the cookie (web) or the
   * X-Guest-Cart-Token header (mobile), and is cleared once both are merged.
   */
  private async mergeGuestCart(req: Request, res: Response, userId: string): Promise<void> {
    // The guest cart belongs to the store: signing in to the admin leaves it.
    if (clientAppOf(req) === "admin") {
      return;
    }

    const guestToken = readGuestCartToken(req);

    if (!guestToken) {
      return;
    }

    await this.cartService.mergeGuestCartIntoUser(guestToken, userId);
    await this.wishlistService.mergeGuestWishlistIntoUser(guestToken, userId);
    res.clearCookie(GUEST_CART_TOKEN_COOKIE, { path: "/" });
  }

  private respondWithSession(
    session: AuthSession,
    platform: ClientPlatform,
    req: Request,
    res: Response,
  ): AuthResponseBody {
    const names = authCookieNames(clientAppOf(req));
    res.cookie(names.access, session.accessToken, buildAccessTokenCookieOptions(this.config));
    res.cookie(names.refresh, session.refreshToken, buildRefreshTokenCookieOptions(this.config));

    if (platform === "mobile") {
      return session;
    }

    // Web: tokens travel only via the httpOnly cookies just set above --
    // never in the body, or httpOnly buys nothing against XSS.
    return { user: session.user };
  }
}
