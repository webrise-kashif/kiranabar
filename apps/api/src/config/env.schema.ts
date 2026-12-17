import { z } from "zod";

const httpUrl = z
  .string()
  .regex(/^https?:\/\/\S+$/, "Expected an http(s) URL")
  .transform((url) => url.replace(/\/+$/, ""));

/** Required once STORAGE_PROVIDER=s3, so a half-configured bucket fails at startup. */
const S3_REQUIRED = [
  "STORAGE_BUCKET",
  "STORAGE_REGION",
  "STORAGE_ACCESS_KEY_ID",
  "STORAGE_SECRET_ACCESS_KEY",
  "STORAGE_PUBLIC_URL",
] as const;

/** Required once EMAIL_PROVIDER=smtp; a login is optional (some relays need none). */
const SMTP_REQUIRED = ["SMTP_HOST", "EMAIL_FROM"] as const;

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(3000),

    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

    // Comma-separated list of allowed browser origins. Only relevant to the two
    // browser clients (Web Store, Admin Portal) -- the future React Native app
    // isn't subject to CORS.
    CORS_ORIGINS: z.string().default(""),

    // Signing secrets for access vs. refresh tokens are deliberately distinct
    // -- a leaked access-token secret must not also compromise refresh
    // tokens. Both are required: there is no safe default for a secret.
    AUTH_JWT_ACCESS_SECRET: z
      .string()
      .min(32, "AUTH_JWT_ACCESS_SECRET must be at least 32 characters"),
    AUTH_JWT_REFRESH_SECRET: z
      .string()
      .min(32, "AUTH_JWT_REFRESH_SECRET must be at least 32 characters"),
    // Matches the subset of `ms`-style durations this app actually uses (see
    // apps/api/src/auth/duration.util.ts, which parses this same shape).
    AUTH_JWT_ACCESS_TTL: z
      .string()
      .regex(/^\d+(ms|s|m|h|d)$/, 'Expected a duration like "15m" or "30d"')
      .default("15m"),
    AUTH_JWT_REFRESH_TTL: z
      .string()
      .regex(/^\d+(ms|s|m|h|d)$/, 'Expected a duration like "15m" or "30d"')
      .default("30d"),

    // Image uploads (POST /uploads/images). "none" leaves them switched off
    // (the endpoint answers 503); "s3" is any S3-compatible bucket -- AWS S3,
    // Cloudflare R2, or versitygw in development (docker-compose.yml).
    STORAGE_PROVIDER: z.enum(["none", "s3"]).default("none"),
    STORAGE_BUCKET: z.string().min(1).optional(),
    STORAGE_REGION: z.string().min(1).optional(),
    STORAGE_ACCESS_KEY_ID: z.string().min(1).optional(),
    STORAGE_SECRET_ACCESS_KEY: z.string().min(1).optional(),
    // Only for a non-AWS service (R2, versitygw, ...); omit for AWS S3.
    STORAGE_ENDPOINT: httpUrl.optional(),
    // Bucket in the path (http://host/bucket/key) instead of the hostname --
    // what most self-hosted S3 servers need.
    STORAGE_FORCE_PATH_STYLE: z.stringbool().default(false),
    // Where browsers read uploaded files: the bucket's public URL or a CDN in
    // front of it. An uploaded object's URL is this + "/" + its key.
    STORAGE_PUBLIC_URL: httpUrl.optional(),

    // Emails to customers (order confirmations). "none" sends nothing; "log"
    // saves each one as an HTML file under apps/api/.mail/ (development);
    // "smtp" sends through any SMTP server -- Gmail with an app password,
    // Brevo, Resend, ...
    EMAIL_PROVIDER: z.enum(["none", "log", "smtp"]).default("none"),
    // The sender, e.g. "Kiranabar <kiranabarofficial@gmail.com>".
    EMAIL_FROM: z.string().min(1).optional(),
    SMTP_HOST: z.string().min(1).optional(),
    // 587 with STARTTLS (SMTP_SECURE=false), or 465 with SMTP_SECURE=true.
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_SECURE: z.stringbool().default(false),
    SMTP_USER: z.string().min(1).optional(),
    SMTP_PASS: z.string().min(1).optional(),
    // The store's public address, for links in emails.
    STORE_URL: httpUrl.default("http://localhost:3001"),
    // Days after delivery to email account customers asking for reviews.
    REVIEW_REMINDER_DAYS: z.coerce.number().int().min(1).default(3),
    // The Admin Portal's address, for links in staff emails.
    ADMIN_URL: httpUrl.default("http://localhost:5173"),
    // Who's told about each new order: comma-separated staff addresses.
    // Unset, it goes to the store's own address (email/store-details.ts).
    ORDER_NOTIFICATION_EMAILS: z
      .string()
      .transform((list) =>
        list
          .split(",")
          .map((address) => address.trim())
          .filter(Boolean),
      )
      .pipe(z.array(z.email("Expected comma-separated email addresses")).min(1))
      .optional(),
  })
  .superRefine((env, ctx) => {
    const require = (keys: readonly (keyof typeof env)[], when: string) => {
      for (const key of keys) {
        if (env[key] === undefined) {
          ctx.addIssue({ code: "custom", path: [key], message: `${key} is required when ${when}` });
        }
      }
    };
    if (env.STORAGE_PROVIDER === "s3") require(S3_REQUIRED, "STORAGE_PROVIDER=s3");
    if (env.EMAIL_PROVIDER === "smtp") require(SMTP_REQUIRED, "EMAIL_PROVIDER=smtp");
  });

export type Env = z.infer<typeof envSchema>;

/**
 * Passed to `ConfigModule.forRoot({ validate })` -- runs once at startup so a
 * misconfigured environment fails fast instead of surfacing as a runtime
 * error deep inside a request handler.
 */
export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }

  return result.data;
}
