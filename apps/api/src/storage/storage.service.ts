import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { AppConfigService, type StorageConfig } from "../config/app-config.service";

/** A key as uploads name them: a folder, then a random name (e.g. videos/<uuid>.mp4). */
const UPLOADED_KEY = /^[a-z]+\/[0-9a-f-]+\.[a-z0-9]+$/;

/**
 * The only code that talks to object storage: any S3-compatible bucket
 * (AWS S3, Cloudflare R2, versitygw in development). Objects are written
 * with credentials and read by browsers through the bucket's public URL.
 */
@Injectable()
export class StorageService {
  private readonly config: StorageConfig;
  private readonly client: S3Client | null;

  constructor(appConfig: AppConfigService) {
    this.config = appConfig.storage;
    this.client =
      this.config.provider === "s3"
        ? new S3Client({
            region: this.config.region,
            endpoint: this.config.endpoint,
            forcePathStyle: this.config.forcePathStyle,
            credentials: {
              accessKeyId: this.config.accessKeyId,
              secretAccessKey: this.config.secretAccessKey,
            },
          })
        : null;
  }

  /** Stores `body` under `key` and returns the URL browsers read it from. */
  async putPublicObject(key: string, body: Buffer, contentType: string): Promise<string> {
    if (this.config.provider !== "s3" || !this.client) {
      throw new ServiceUnavailableException("Image uploads aren't set up on this server");
    }

    await this.client.send(
      new PutObjectCommand({
        Bucket: this.config.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        // Keys are random and never reused, so the content behind a URL
        // never changes.
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );
    return `${this.config.publicUrl}/${key}`;
  }

  /**
   * Deletes the file behind one of this bucket's URLs, as putPublicObject
   * returned it. Anything else -- a YouTube link, another site's file --
   * isn't ours to delete and is left alone, as is everything when storage
   * isn't set up.
   */
  async deletePublicObject(url: string): Promise<void> {
    if (this.config.provider !== "s3" || !this.client) return;
    const prefix = `${this.config.publicUrl}/`;
    if (!url.startsWith(prefix)) return;
    const key = url.slice(prefix.length);
    if (!UPLOADED_KEY.test(key)) return;

    await this.client.send(new DeleteObjectCommand({ Bucket: this.config.bucket, Key: key }));
  }
}
