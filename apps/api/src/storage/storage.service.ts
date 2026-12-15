import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { AppConfigService, type StorageConfig } from "../config/app-config.service";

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
}
