import { Module } from "@nestjs/common";
import { EmailModule } from "../email/email.module";
import { SettingsModule } from "../settings/settings.module";
import { ProductReviewsController } from "./product-reviews.controller";
import { ReviewRemindersService } from "./review-reminders.service";
import { ReviewsController } from "./reviews.controller";
import { ReviewsService } from "./reviews.service";

@Module({
  imports: [EmailModule, SettingsModule],
  controllers: [ProductReviewsController, ReviewsController],
  providers: [ReviewsService, ReviewRemindersService],
})
export class ReviewsModule {}
