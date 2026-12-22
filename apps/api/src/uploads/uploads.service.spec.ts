import { BadRequestException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StorageService } from "../storage/storage.service";
import { UploadsService } from "./uploads.service";

// The first bytes of each format -- what the service actually inspects.
const SIGNATURES = {
  png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  jpeg: [0xff, 0xd8, 0xff, 0xe0],
  gif: [...Buffer.from("GIF89a")],
  webp: [...Buffer.from("RIFF"), 0x24, 0x00, 0x00, 0x00, ...Buffer.from("WEBP")],
};

function file(bytes: number[], rest = "rest-of-the-image") {
  const buffer = Buffer.concat([Buffer.from(bytes), Buffer.from(rest)]);
  return { buffer, size: buffer.length };
}

describe("UploadsService", () => {
  let storage: { putPublicObject: ReturnType<typeof vi.fn> };
  let service: UploadsService;

  beforeEach(() => {
    storage = {
      putPublicObject: vi.fn((key: string) => Promise.resolve(`https://images.test/${key}`)),
    };
    service = new UploadsService(storage as unknown as StorageService);
  });

  it.each([
    ["png", "image/png"],
    ["jpeg", "image/jpeg"],
    ["gif", "image/gif"],
    ["webp", "image/webp"],
  ] as const)(
    "stores a %s image under a random name and returns its public URL",
    async (format, contentType) => {
      const upload = file(SIGNATURES[format]);

      const result = await service.uploadImage(upload);

      const extension = format === "jpeg" ? "jpg" : format;
      const [key, body, type] = storage.putPublicObject.mock.calls[0]!;
      expect(key).toMatch(new RegExp(`^images/[0-9a-f-]{36}\\.${extension}$`));
      expect(body).toBe(upload.buffer);
      expect(type).toBe(contentType);
      expect(result).toEqual({ url: `https://images.test/${key}` });
    },
  );

  it("gives every upload its own name", async () => {
    await service.uploadImage(file(SIGNATURES.png));
    await service.uploadImage(file(SIGNATURES.png));

    const [first, second] = storage.putPublicObject.mock.calls.map(([key]) => key);
    expect(first).not.toBe(second);
  });

  it.each([
    ["an SVG (it can carry scripts)", [...Buffer.from('<svg xmlns="http://www.w3.org/2000/svg">')]],
    ["a text file", [...Buffer.from("hello, world")]],
    ["a PDF", [...Buffer.from("%PDF-1.7")]],
    ["a RIFF file that isn't WebP", [...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WAVE")]],
  ])("refuses %s without storing anything", async (_name, bytes) => {
    await expect(service.uploadImage(file(bytes, ""))).rejects.toThrow(
      new BadRequestException("Choose a JPEG, PNG, WebP, or GIF image"),
    );
    expect(storage.putPublicObject).not.toHaveBeenCalled();
  });

  it("asks for a file when none was sent", async () => {
    await expect(service.uploadImage(undefined)).rejects.toThrow(
      new BadRequestException("Choose an image to upload"),
    );
    expect(storage.putPublicObject).not.toHaveBeenCalled();
  });

  describe("videos", () => {
    /** An MP4-family file's first box: its size, "ftyp", then the brand. */
    const ftyp = (brand: string) => [0x00, 0x00, 0x00, 0x18, ...Buffer.from(`ftyp${brand}`)];
    /** A Matroska-family file: the EBML header, then its document type. */
    const ebml = (docType: string) => [
      0x1a,
      0x45,
      0xdf,
      0xa3,
      0x9f,
      0x42,
      0x82,
      0x84,
      ...Buffer.from(docType),
    ];

    it.each([
      ["an MP4", ftyp("isom"), "mp4", "video/mp4"],
      ["an MP4 from a phone", ftyp("mp42"), "mp4", "video/mp4"],
      ["a WebM", ebml("webm"), "webm", "video/webm"],
    ] as const)("stores %s under a random name", async (_name, bytes, extension, contentType) => {
      const upload = file([...bytes], "rest-of-the-video");

      const result = await service.uploadVideo(upload);

      const [key, body, type] = storage.putPublicObject.mock.calls[0]!;
      expect(key).toMatch(new RegExp(`^videos/[0-9a-f-]{36}\\.${extension}$`));
      expect(body).toBe(upload.buffer);
      expect(type).toBe(contentType);
      expect(result).toEqual({ url: `https://images.test/${key}` });
    });

    it.each([
      // QuickTime: iPhones' default, but most browsers outside Safari can't play it.
      ["a QuickTime .mov", ftyp("qt  ")],
      ["a Matroska .mkv", ebml("matroska")],
      ["an image", SIGNATURES.png],
      ["a text file", [...Buffer.from("hello, world")]],
    ])("refuses %s without storing anything", async (_name, bytes) => {
      await expect(service.uploadVideo(file([...bytes], ""))).rejects.toThrow(
        new BadRequestException("Choose an MP4 or WebM video"),
      );
      expect(storage.putPublicObject).not.toHaveBeenCalled();
    });

    it("asks for a file when none was sent", async () => {
      await expect(service.uploadVideo(undefined)).rejects.toThrow(
        new BadRequestException("Choose a video to upload"),
      );
    });
  });
});
