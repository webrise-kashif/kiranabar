import { Module } from "@nestjs/common";
import { CartModule } from "../cart/cart.module";
import { SettingsModule } from "../settings/settings.module";
import { OrdersController } from "./orders.controller";
import { OrdersService } from "./orders.service";

@Module({
  imports: [CartModule, SettingsModule],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
