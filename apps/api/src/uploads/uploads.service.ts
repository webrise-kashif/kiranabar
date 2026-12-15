import { randomUUID } from "node:crypto";
import { BadRequestException, Injectable } from "@nestjs/common";
import type { UploadedImage } from "@kiranabar/types";
import { StorageService } from "../storage/storage.service";

/** The part of an uploaded file the service needs (multer's file has more). */
export interface ImageFile {
  buffer: Buffer;
  size: number;
}

interface ImageFormat {
  extension: string;
  contentType: string;
  matches: (bytes: Buffer) => boolean;
}

function startsWith(bytes: Buffer, signature: number[] | string, offset = 0): boolean {
  const expected = typeof signature === "string" ? Buffer.from(signature) : Buffer.from(signature);
  return bytes.subarray(offset, offset + expected.length).equals(expected);
}

/**
 * Raster formats every browser shows. Recognised by their first bytes, never
 * by the file name or the client's declared type, which anyone can fake.
 * SVG is deliberately absent: it's a document that can carry scripts.
 */
const IMAGE_FORMATS: ImageFormat[] = [
  {
    extension: "png",
    contentType: "image/png",
    matches: (bytes) => startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  {
    extension: "jpg",
    contentType: "image/jpeg",
    matches: (bytes) => startsWith(bytes, [0xff, 0xd8, 0xff]),
  },
  {
    extension: "gif",
    contentType: "image/gif",
    matches: (bytes) => startsWith(bytes, "GIF87a") || startsWith(bytes, "GIF89a"),
  },
  {
    extension: "webp",
    contentType: "image/webp",
    matches: (bytes) => startsWith(bytes, "RIFF") && startsWith(bytes, "WEBP", 8),
  },
];

@Injectable()
export class UploadsService {
  constructor(private readonly storage: StorageService) {}

  async uploadImage(file: ImageFile | undefined): Promise<UploadedImage> {
    if (!file || file.size === 0) {
      throw new BadRequestException("Choose an image to upload");
    }

    const format = IMAGE_FORMATS.find((candidate) => candidate.matches(file.buffer));
    if (!format) {
      throw new BadRequestException("Choose a JPEG, PNG, WebP, or GIF image");
    }

    // A random name: never the client's file name (which could collide or
    // carry path tricks), and safe to cache forever since it never changes.
    const key = `images/${randomUUID()}.${format.extension}`;
    const url = await this.storage.putPublicObject(key, file.buffer, format.contentType);
    return { url };
  }
}
