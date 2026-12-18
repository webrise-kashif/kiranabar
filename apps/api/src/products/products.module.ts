import { Module } from "@nestjs/common";
import { SettingsModule } from "../settings/settings.module";
import { CollectionsModule } from "../collections/collections.module";
import { ProductsController } from "./products.controller";
import { ProductsService } from "./products.service";

@Module({
  imports: [CollectionsModule, SettingsModule],
  controllers: [ProductsController],
  providers: [ProductsService],
  exports: [ProductsService],
})
export class ProductsModule {}
