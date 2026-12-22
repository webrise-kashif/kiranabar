import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { VersioningType, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import { ZodValidationPipe } from "nestjs-zod";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";
import { HttpExceptionFilter } from "../src/common/filters/http-exception.filter";
import { ResponseEnvelopeInterceptor } from "../src/common/interceptors/response-envelope.interceptor";
import { AppConfigService } from "../src/config/app-config.service";

// Requires the seeded database and S3-compatible storage configured in
// .env (docker-compose.yml's `storage` service, or `pnpm storage:dev`),
// with the bucket created by `pnpm storage:setup`.
describe("Uploads (e2e)", () => {
  let app: INestApplication;
  let adminCookies: string[];
  let customerCookies: string[];
  const uploadedUrls: string[] = [];

  // A real (1x1) PNG.
  const PNG = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );

  function extractCookies(res: request.Response): string[] {
    const raw: unknown = res.headers["set-cookie"];
    return Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  }

  async function login(email: string): Promise<string[]> {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email, password: "dev-password-123" })
      .expect(200);
    return extractCookies(res);
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api");
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });
    app.use(cookieParser());
    app.useGlobalPipes(new ZodValidationPipe());
    app.useGlobalInterceptors(new ResponseEnvelopeInterceptor());
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    adminCookies = await login("admin@example.com");
    customerCookies = await login("customer@example.com");
  });

  afterAll(async () => {
    const storage = app.get(AppConfigService).storage;
    if (storage.provider === "s3") {
      const s3 = new S3Client({
        region: storage.region,
        endpoint: storage.endpoint,
        forcePathStyle: storage.forcePathStyle,
        credentials: {
          accessKeyId: storage.accessKeyId,
          secretAccessKey: storage.secretAccessKey,
        },
      });
      for (const url of uploadedUrls) {
        const Key = url.slice(storage.publicUrl.length + 1);
        await s3.send(new DeleteObjectCommand({ Bucket: storage.bucket, Key }));
      }
    }
    await app.close();
  });

  const upload = () => request(app.getHttpServer()).post("/api/v1/uploads/images");

  it("rejects an unauthenticated caller", async () => {
    await upload().attach("file", PNG, "pixel.png").expect(401);
  });

  it("rejects a CUSTOMER", async () => {
    await upload().set("Cookie", customerCookies).attach("file", PNG, "pixel.png").expect(403);
  });

  it("stores an ADMIN's image and returns a URL anyone can read it from", async () => {
    const res = await upload()
      .set("Cookie", adminCookies)
      .attach("file", PNG, "pixel.png")
      .expect(201);

    const { url } = (res.body as { data: { url: string } }).data;
    uploadedUrls.push(url);
    expect(url).toMatch(/\/images\/[0-9a-f-]{36}\.png$/);

    // No credentials: how a browser loads it.
    const image = await fetch(url);
    expect(image.status).toBe(200);
    expect(image.headers.get("content-type")).toBe("image/png");
    expect(Buffer.from(await image.arrayBuffer()).equals(PNG)).toBe(true);
  });

  it("refuses a file that isn't an image, whatever it claims to be", async () => {
    const res = await upload()
      .set("Cookie", adminCookies)
      .attach("file", Buffer.from("<svg onload=alert(1)>"), {
        filename: "pixel.png",
        contentType: "image/png",
      })
      .expect(400);

    expect(res.body).toMatchObject({
      error: { message: "Choose a JPEG, PNG, WebP, or GIF image" },
    });
  });

  it("asks for a file when the request has none", async () => {
    const res = await upload().set("Cookie", adminCookies).field("note", "no file").expect(400);

    expect(res.body).toMatchObject({ error: { message: "Choose an image to upload" } });
  });

  it("refuses an image over 5 MB with 413", async () => {
    const tooBig = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]);

    const res = await upload()
      .set("Cookie", adminCookies)
      .attach("file", tooBig, "huge.png")
      .expect(413);

    expect(res.body).toMatchObject({ error: { message: "Images can be at most 5 MB" } });
  });

  describe("videos", () => {
    // The start of an MP4: a 24-byte "ftyp" box with the "isom" brand.
    const MP4 = Buffer.concat([
      Buffer.from([0x00, 0x00, 0x00, 0x18]),
      Buffer.from("ftypisom"),
      Buffer.from([0x00, 0x00, 0x02, 0x00]),
      Buffer.from("isomiso2"),
      Buffer.from("rest-of-the-video"),
    ]);
    const uploadVideo = () => request(app.getHttpServer()).post("/api/v1/uploads/videos");

    it("rejects a CUSTOMER", async () => {
      await uploadVideo().set("Cookie", customerCookies).attach("file", MP4, "a.mp4").expect(403);
    });

    it("stores an ADMIN's MP4 and returns a URL anyone can play it from", async () => {
      const res = await uploadVideo()
        .set("Cookie", adminCookies)
        .attach("file", MP4, "clip.mp4")
        .expect(201);

      const { url } = (res.body as { data: { url: string } }).data;
      uploadedUrls.push(url);
      expect(url).toMatch(/\/videos\/[0-9a-f-]{36}\.mp4$/);

      const video = await fetch(url);
      expect(video.status).toBe(200);
      expect(video.headers.get("content-type")).toBe("video/mp4");
    });

    it("refuses a file that isn't a video", async () => {
      const res = await uploadVideo()
        .set("Cookie", adminCookies)
        .attach("file", PNG, { filename: "clip.mp4", contentType: "video/mp4" })
        .expect(400);

      expect(res.body).toMatchObject({ error: { message: "Choose an MP4 or WebM video" } });
    });

    it("refuses a video over 50 MB with 413", async () => {
      const tooBig = Buffer.concat([MP4, Buffer.alloc(50 * 1024 * 1024)]);

      const res = await uploadVideo()
        .set("Cookie", adminCookies)
        .attach("file", tooBig, "huge.mp4")
        .expect(413);

      expect(res.body).toMatchObject({ error: { message: "Videos can be at most 50 MB" } });
    });
  });
});
