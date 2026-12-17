import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import type {
  CustomerOrderHistory,
  Order,
  OrderTracking,
  PaginatedResult,
  PlacedOrder,
  PublicUser,
} from "@kiranabar/types";
import type { Request } from "express";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { OptionalUser } from "../auth/decorators/optional-user.decorator";
import { Public } from "../auth/decorators/public.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { OptionalJwtAuthGuard } from "../auth/guards/optional-jwt-auth.guard";
import { isStaff } from "../auth/is-staff.util";
import { readGuestCartToken } from "../cart/guest-cart-cookie.util";
import { CheckoutDto } from "./dto/checkout.dto";
import { OrderAccessQueryDto } from "./dto/order-access-query.dto";
import { OrderQueryDto } from "./dto/order-query.dto";
import { RefundDto } from "./dto/refund.dto";
import { TrackOrderDto } from "./dto/track-order.dto";
import { UpdateOrderStatusDto } from "./dto/update-order-status.dto";
import { OrdersService, type OrderViewer } from "./orders.service";

/**
 * Checkout works with or without an account: a signed-in customer's cart
 * and email come from their session; a guest's cart from their guest cart
 * token (cookie or `X-Guest-Cart-Token`), and the response carries a
 * one-time `accessToken` for their order. Reading or cancelling one order
 * takes either a session or that token (`?token=`). Listing orders needs a
 * session and is role-aware (staff see every order, a CUSTOMER only their
 * own); status updates and customer history are staff-only.
 */
@Controller("orders")
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Post("checkout")
  checkout(
    @OptionalUser() user: PublicUser | undefined,
    @Req() req: Request,
    @Body() dto: CheckoutDto,
  ): Promise<PlacedOrder> {
    return this.ordersService.checkout(
      user ? { userId: user.id, email: user.email } : { guestToken: readGuestCartToken(req) },
      dto,
    );
  }

  /** "Track your order": the order number and mobile number, both required to match. */
  @Public()
  @Post("track")
  @HttpCode(200)
  trackOrder(@Body() dto: TrackOrderDto): Promise<OrderTracking> {
    return this.ordersService.trackOrder(dto);
  }

  @Get()
  findOrders(
    @CurrentUser() user: PublicUser,
    @Query() query: OrderQueryDto,
  ): Promise<PaginatedResult<Order>> {
    return this.ordersService.findOrders(user.id, isStaff(user), query);
  }

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Get(":id")
  findOrder(
    @OptionalUser() user: PublicUser | undefined,
    @Query() query: OrderAccessQueryDto,
    @Param("id") id: string,
  ): Promise<Order> {
    return this.ordersService.findOrder(viewerOf(user, query), id);
  }

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Patch(":id/cancel")
  cancelOrder(
    @OptionalUser() user: PublicUser | undefined,
    @Query() query: OrderAccessQueryDto,
    @Param("id") id: string,
  ): Promise<Order> {
    return this.ordersService.cancelOrder(
      query.token ? { token: query.token } : { userId: viewerId(user) },
      id,
    );
  }

  /** PLACED -> CONFIRMED -> SHIPPED -> DELIVERED, or CANCELLED before shipping / RETURNED after. */
  @Roles("ADMIN", "SUPER_ADMIN")
  @Patch(":id/status")
  updateStatus(@Param("id") id: string, @Body() dto: UpdateOrderStatusDto): Promise<Order> {
    return this.ordersService.updateStatus(id, dto.status);
  }

  /**
   * Records money paid back on a delivered order, and the items that came
   * back (put back into stock). The customer is emailed.
   */
  @Roles("ADMIN", "SUPER_ADMIN")
  @Post(":id/refunds")
  recordRefund(
    @Param("id") id: string,
    @Body() dto: RefundDto,
    @CurrentUser() staff: PublicUser,
  ): Promise<Order> {
    return this.ordersService.recordRefund(id, dto, staff.id);
  }

  /** How the other orders to this order's mobile number went -- to spot repeat refusals. */
  @Roles("ADMIN", "SUPER_ADMIN")
  @Get(":id/customer-history")
  customerHistory(@Param("id") id: string): Promise<CustomerOrderHistory> {
    return this.ordersService.customerHistory(id);
  }
}

/** A token wins over a session: it names exactly one guest order. */
function viewerOf(user: PublicUser | undefined, query: OrderAccessQueryDto): OrderViewer {
  if (query.token) return { token: query.token };
  return { userId: viewerId(user), isStaff: isStaff(user!) };
}

/** Neither a session nor a token: the caller has to sign in (or use their order link). */
function viewerId(user: PublicUser | undefined): string {
  if (!user) throw new UnauthorizedException("Sign in, or use the link from your order");
  return user.id;
}
