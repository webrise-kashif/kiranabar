import { Body, Controller, Delete, Get, Param, Patch, Query } from "@nestjs/common";
import type { AdminReview, PaginatedResult } from "@kiranabar/types";
import { Roles } from "../auth/decorators/roles.decorator";
import { AdminReviewQueryDto } from "./dto/admin-review-query.dto";
import { ModerateReviewDto } from "./dto/moderate-review.dto";
import { ReviewsService } from "./reviews.service";

/** Moderating every product's reviews: ADMIN/SUPER_ADMIN only. */
@Roles("ADMIN", "SUPER_ADMIN")
@Controller("reviews")
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get()
  list(@Query() query: AdminReviewQueryDto): Promise<PaginatedResult<AdminReview>> {
    return this.reviewsService.listAll(query);
  }

  @Patch(":id")
  moderate(@Param("id") id: string, @Body() dto: ModerateReviewDto): Promise<AdminReview> {
    return this.reviewsService.moderate(id, dto);
  }

  @Delete(":id")
  async remove(@Param("id") id: string): Promise<{ success: true }> {
    await this.reviewsService.remove(id);
    return { success: true };
  }
}
