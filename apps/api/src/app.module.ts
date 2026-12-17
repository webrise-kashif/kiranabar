import { Module } from "@nestjs/common";
import { ScheduleModule } from "@nestjs/schedule";
import { AuthModule } from "./auth/auth.module";
import { CartModule } from "./cart/cart.module";
import { CollectionsModule } from "./collections/collections.module";
import { AppConfigModule } from "./config/app-config.module";
import { HealthModule } from "./health/health.module";
import { InventoryModule } from "./inventory/inventory.module";
import { OrdersModule } from "./orders/orders.module";
import { PaymentsModule } from "./payments/payments.module";
import { PrismaModule } from "./prisma/prisma.module";
import { ProductsModule } from "./products/products.module";
import { ShippingModule } from "./shipping/shipping.module";
import { ReviewsModule } from "./reviews/reviews.module";
import { SettingsModule } from "./settings/settings.module";
import { DashboardModule } from "./dashboard/dashboard.module";
import { SlidesModule } from "./slides/slides.module";
import { UploadsModule } from "./uploads/uploads.module";
import { WishlistModule } from "./wishlist/wishlist.module";
import { UsersModule } from "./users/users.module";

@Module({
  imports: [
    AppConfigModule,
    // Timed jobs, e.g. the hourly review reminders (reviews/).
    ScheduleModule.forRoot(),
    PrismaModule,
    HealthModule,
    // Domain foundations -- module boundaries only, no business logic yet.
    // See docs/requirements.md for scope and CLAUDE.md for the rules on
    // what "foundation only" means for each of these.
    AuthModule,
    UsersModule,
    ProductsModule,
    CollectionsModule,
    InventoryModule,
    SettingsModule,
    DashboardModule,
    CartModule,
    OrdersModule,
    PaymentsModule,
    ShippingModule,
    UploadsModule,
    WishlistModule,
    ReviewsModule,
    SlidesModule,
  ],
})
export class AppModule {}
