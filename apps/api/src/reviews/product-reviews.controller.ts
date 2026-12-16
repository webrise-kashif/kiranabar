import { Body, Controller, Delete, Get, Param, Put, Query } from "@nestjs/common";
import type { MyReview, ProductReviews, PublicUser, Review } from "@kiranabar/types";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Public } from "../auth/decorators/public.decorator";
import { ReviewQueryDto } from "./dto/review-query.dto";
import { WriteReviewDto } from "./dto/write-review.dto";
import { ReviewsService } from "./reviews.service";

/**
 * A product's reviews. Reading them is public; a signed-in customer reads,
 * writes (PUT: create or rewrite) and deletes their own at ".../mine" --
 * allowed once they've received the product (see ReviewsService).
 */
@Controller("products/:idOrSlug/reviews")
export class ProductReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Public()
  @Get()
  list(
    @Param("idOrSlug") idOrSlug: string,
    @Query() query: ReviewQueryDto,
  ): Promise<ProductReviews> {
    return this.reviewsService.listForProduct(idOrSlug, query);
  }

  @Get("mine")
  findMine(
    @CurrentUser() user: PublicUser,
    @Param("idOrSlug") idOrSlug: string,
  ): Promise<MyReview> {
    return this.reviewsService.findMine(user.id, idOrSlug);
  }

  @Put("mine")
  writeMine(
    @CurrentUser() user: PublicUser,
    @Param("idOrSlug") idOrSlug: string,
    @Body() dto: WriteReviewDto,
  ): Promise<Review> {
    return this.reviewsService.writeMine(user.id, idOrSlug, dto);
  }

  @Delete("mine")
  async removeMine(
    @CurrentUser() user: PublicUser,
    @Param("idOrSlug") idOrSlug: string,
  ): Promise<{ success: true }> {
    await this.reviewsService.removeMine(user.id, idOrSlug);
    return { success: true };
  }
}
