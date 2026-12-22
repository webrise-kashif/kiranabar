import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { ServiceUnavailableException } from "@nestjs/common";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppConfigService, StorageConfig } from "../config/app-config.service";
import { StorageService } from "./storage.service";

const S3_CONFIG: StorageConfig = {
  provider: "s3",
  bucket: "kiranabar-images",
  region: "us-east-1",
  accessKeyId: "key",
  secretAccessKey: "secret",
  endpoint: "http://localhost:7070",
  forcePathStyle: true,
  publicUrl: "http://localhost:7070/kiranabar-images",
};

function buildService(storage: StorageConfig): StorageService {
  return new StorageService({ storage } as AppConfigService);
}

describe("StorageService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("stores an object in the bucket, cacheable forever, and returns its public URL", async () => {
    const send = vi.spyOn(S3Client.prototype, "send").mockResolvedValue({} as never);
    const body = Buffer.from("png-bytes");

    const url = await buildService(S3_CONFIG).putPublicObject("images/abc.png", body, "image/png");

    expect(url).toBe("http://localhost:7070/kiranabar-images/images/abc.png");
    const command = send.mock.calls[0]![0];
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect((command as PutObjectCommand).input).toEqual({
      Bucket: "kiranabar-images",
      Key: "images/abc.png",
      Body: body,
      ContentType: "image/png",
      CacheControl: "public, max-age=31536000, immutable",
    });
  });

  it("answers 503 when uploads aren't set up, without calling S3", async () => {
    const send = vi.spyOn(S3Client.prototype, "send");

    await expect(
      buildService({ provider: "none" }).putPublicObject(
        "images/abc.png",
        Buffer.from("x"),
        "image/png",
      ),
    ).rejects.toThrow(
      new ServiceUnavailableException("Image uploads aren't set up on this server"),
    );
    expect(send).not.toHaveBeenCalled();
  });
  describe("deleting a stored file", () => {
    it("deletes the object behind one of the bucket's URLs", async () => {
      const send = vi.spyOn(S3Client.prototype, "send").mockResolvedValue({} as never);

      await buildService(S3_CONFIG).deletePublicObject(
        "http://localhost:7070/kiranabar-images/videos/abc.mp4",
      );

      const command = send.mock.calls[0]![0];
      expect(command).toBeInstanceOf(DeleteObjectCommand);
      expect((command as DeleteObjectCommand).input).toEqual({
        Bucket: "kiranabar-images",
        Key: "videos/abc.mp4",
      });
    });

    it.each([
      ["a YouTube link", "https://youtu.be/dQw4w9WgXcQ"],
      ["another site's file", "https://cdn.example.com/videos/abc.mp4"],
      ["a look-alike address", "http://localhost:7070/kiranabar-images-old/videos/abc.mp4"],
      ["a path that climbs out", "http://localhost:7070/kiranabar-images/../other/abc.mp4"],
    ])("leaves %s alone", async (_name, url) => {
      const send = vi.spyOn(S3Client.prototype, "send");

      await buildService(S3_CONFIG).deletePublicObject(url);

      expect(send).not.toHaveBeenCalled();
    });

    it("does nothing when storage isn't set up", async () => {
      await expect(
        buildService({ provider: "none" }).deletePublicObject("https://cdn.example.com/a.mp4"),
      ).resolves.toBeUndefined();
    });
  });
});
