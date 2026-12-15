import type { Collection, CollectionWithChildren } from "@kiranabar/types";
import type { Collection as PrismaCollection } from "@prisma/client";

export function toCollection(collection: PrismaCollection): Collection {
  return {
    id: collection.id,
    name: collection.name,
    slug: collection.slug,
    description: collection.description,
    status: collection.status,
    parentId: collection.parentId,
    imageUrl: collection.imageUrl,
    createdAt: collection.createdAt.toISOString(),
    updatedAt: collection.updatedAt.toISOString(),
  };
}

export function toCollectionWithChildren(
  collection: PrismaCollection & { children: PrismaCollection[] },
): CollectionWithChildren {
  return { ...toCollection(collection), children: collection.children.map(toCollection) };
}
