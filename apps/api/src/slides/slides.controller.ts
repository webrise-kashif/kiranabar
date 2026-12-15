import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from "@nestjs/common";
import type { Slide } from "@kiranabar/types";
import { Public } from "../auth/decorators/public.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { CreateSlideDto } from "./dto/create-slide.dto";
import { ReorderSlidesDto } from "./dto/reorder-slides.dto";
import { UpdateSlideDto } from "./dto/update-slide.dto";
import { SlidesService } from "./slides.service";

/**
 * The store's home page slideshow. GET /slides is what shoppers see -- the
 * same for everyone, staff included, so an admin browsing the store sees
 * exactly what customers do. Managing slides is ADMIN/SUPER_ADMIN only.
 */
@Controller("slides")
export class SlidesController {
  constructor(private readonly slidesService: SlidesService) {}

  @Public()
  @Get()
  listLive(): Promise<Slide[]> {
    return this.slidesService.listLive();
  }

  // Declared before ":id" so "all" isn't taken for an id.
  @Roles("ADMIN", "SUPER_ADMIN")
  @Get("all")
  listAll(): Promise<Slide[]> {
    return this.slidesService.listAll();
  }

  @Roles("ADMIN", "SUPER_ADMIN")
  @Put("order")
  reorder(@Body() dto: ReorderSlidesDto): Promise<Slide[]> {
    return this.slidesService.reorder(dto.ids);
  }

  @Roles("ADMIN", "SUPER_ADMIN")
  @Get(":id")
  findOne(@Param("id") id: string): Promise<Slide> {
    return this.slidesService.findOne(id);
  }

  @Roles("ADMIN", "SUPER_ADMIN")
  @Post()
  create(@Body() dto: CreateSlideDto): Promise<Slide> {
    return this.slidesService.create(dto);
  }

  @Roles("ADMIN", "SUPER_ADMIN")
  @Patch(":id")
  update(@Param("id") id: string, @Body() dto: UpdateSlideDto): Promise<Slide> {
    return this.slidesService.update(id, dto);
  }

  @Roles("ADMIN", "SUPER_ADMIN")
  @Delete(":id")
  async remove(@Param("id") id: string): Promise<{ success: true }> {
    await this.slidesService.remove(id);
    return { success: true };
  }
}
