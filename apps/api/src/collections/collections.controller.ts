import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import type {
  Collection,
  CollectionWithChildren,
  PaginatedResult,
  PublicUser,
} from "@kiranabar/types";
import { OptionalUser } from "../auth/decorators/optional-user.decorator";
import { Public } from "../auth/decorators/public.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { OptionalJwtAuthGuard } from "../auth/guards/optional-jwt-auth.guard";
import { isStaff } from "../auth/is-staff.util";
import { CollectionsService } from "./collections.service";
import { CollectionQueryDto } from "./dto/collection-query.dto";
import { CreateCollectionDto } from "./dto/create-collection.dto";
import { UpdateCollectionDto } from "./dto/update-collection.dto";

@Controller("collections")
export class CollectionsController {
  constructor(private readonly collectionsService: CollectionsService) {}

  /** Public: anonymous/CUSTOMER callers see ACTIVE only; ADMIN/SUPER_ADMIN see everything. */
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Get()
  list(
    @Query() query: CollectionQueryDto,
    @OptionalUser() user: PublicUser | undefined,
  ): Promise<PaginatedResult<Collection>> {
    return this.collectionsService.findMany(query, isStaff(user));
  }

  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Get(":idOrSlug")
  findOne(
    @Param("idOrSlug") idOrSlug: string,
    @OptionalUser() user: PublicUser | undefined,
  ): Promise<CollectionWithChildren> {
    return this.collectionsService.findOne(idOrSlug, isStaff(user));
  }

  @Roles("ADMIN", "SUPER_ADMIN")
  @Post()
  create(@Body() dto: CreateCollectionDto): Promise<Collection> {
    return this.collectionsService.create(dto);
  }

  @Roles("ADMIN", "SUPER_ADMIN")
  @Patch(":id")
  update(@Param("id") id: string, @Body() dto: UpdateCollectionDto): Promise<Collection> {
    return this.collectionsService.update(id, dto);
  }

  /** Soft delete -- sets status to ARCHIVED. See docs/database.md. */
  @Roles("ADMIN", "SUPER_ADMIN")
  @Delete(":id")
  archive(@Param("id") id: string): Promise<Collection> {
    return this.collectionsService.archive(id);
  }

  /** Hard delete -- only allowed once the collection is already ARCHIVED. See docs/architecture.md. */
  @Roles("ADMIN", "SUPER_ADMIN")
  @Delete(":id/permanent")
  async remove(@Param("id") id: string): Promise<{ success: true }> {
    await this.collectionsService.remove(id);
    return { success: true };
  }
}
