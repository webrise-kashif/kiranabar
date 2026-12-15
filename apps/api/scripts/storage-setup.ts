import "dotenv/config";
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketPolicyCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { validateEnv } from "../src/config/env.schema";

/**
 * Creates the image bucket (if missing) and lets anyone read -- but not
 * list -- its objects, which is how the store and admin show uploaded
 * images. Safe to re-run. For development and CI (docker-compose.yml's
 * versitygw); a production bucket is set up once by whoever owns it.
 */
async function main(): Promise<void> {
  const env = validateEnv(process.env);
  if (env.STORAGE_PROVIDER !== "s3") {
    console.log("STORAGE_PROVIDER isn't s3 -- nothing to set up.");
    return;
  }

  // validateEnv guarantees these are set when the provider is s3.
  const Bucket = env.STORAGE_BUCKET!;
  const s3 = new S3Client({
    region: env.STORAGE_REGION!,
    endpoint: env.STORAGE_ENDPOINT,
    forcePathStyle: env.STORAGE_FORCE_PATH_STYLE,
    credentials: {
      accessKeyId: env.STORAGE_ACCESS_KEY_ID!,
      secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY!,
    },
  });

  const exists = await s3.send(new HeadBucketCommand({ Bucket })).then(
    () => true,
    () => false,
  );
  if (!exists) {
    await s3.send(new CreateBucketCommand({ Bucket }));
  }

  await s3.send(
    new PutBucketPolicyCommand({
      Bucket,
      Policy: JSON.stringify({
        Version: "2012-10-17",
        Statement: [
          {
            Sid: "PublicReadObjects",
            Effect: "Allow",
            Principal: "*",
            Action: ["s3:GetObject"],
            Resource: [`arn:aws:s3:::${Bucket}/*`],
          },
        ],
      }),
    }),
  );

  console.log(
    `Bucket "${Bucket}" is ${exists ? "already there" : "created"}; objects are publicly readable.`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
