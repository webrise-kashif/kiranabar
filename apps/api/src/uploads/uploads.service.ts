import { randomUUID } from "node:crypto";
import { BadRequestException, Injectable } from "@nestjs/common";
import type { UploadedImage, UploadedVideo } from "@kiranabar/types";
import { StorageService } from "../storage/storage.service";

/** The part of an uploaded file the service needs (multer's file has more). */
export interface UploadFile {
  buffer: Buffer;
  size: number;
}

interface FileFormat {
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
const IMAGE_FORMATS: FileFormat[] = [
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

/**
 * Videos every current browser plays. Recognised by their first bytes, like
 * images. QuickTime (.mov, an iPhone's default) is left out: most browsers
 * outside Safari can't play it, and nor can they Matroska (.mkv).
 */
const VIDEO_FORMATS: FileFormat[] = [
  {
    extension: "mp4",
    contentType: "video/mp4",
    // An "ftyp" box first, with any brand but QuickTime's.
    matches: (bytes) => startsWith(bytes, "ftyp", 4) && !startsWith(bytes, "qt  ", 8),
  },
  {
    extension: "webm",
    contentType: "video/webm",
    // The EBML header (shared with Matroska), declaring the "webm" type.
    matches: (bytes) =>
      startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3]) && bytes.subarray(0, 64).includes("webm"),
  },
];

@Injectable()
export class UploadsService {
  constructor(private readonly storage: StorageService) {}

  uploadImage(file: UploadFile | undefined): Promise<UploadedImage> {
    return this.store(file, "images", IMAGE_FORMATS, {
      missing: "Choose an image to upload",
      unsupported: "Choose a JPEG, PNG, WebP, or GIF image",
    });
  }

  uploadVideo(file: UploadFile | undefined): Promise<UploadedVideo> {
    return this.store(file, "videos", VIDEO_FORMATS, {
      missing: "Choose a video to upload",
      unsupported: "Choose an MP4 or WebM video",
    });
  }

  private async store(
    file: UploadFile | undefined,
    folder: string,
    formats: FileFormat[],
    messages: { missing: string; unsupported: string },
  ): Promise<{ url: string }> {
    if (!file || file.size === 0) {
      throw new BadRequestException(messages.missing);
    }

    const format = formats.find((candidate) => candidate.matches(file.buffer));
    if (!format) {
      throw new BadRequestException(messages.unsupported);
    }

    // A random name: never the client's file name (which could collide or
    // carry path tricks), and safe to cache forever since it never changes.
    const key = `${folder}/${randomUUID()}.${format.extension}`;
    const url = await this.storage.putPublicObject(key, file.buffer, format.contentType);
    return { url };
  }
}
