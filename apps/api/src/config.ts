import { z } from "zod";

/**
 * Environment schema. The process refuses to boot if a required secret is missing
 * or malformed (fail-fast, FND-2) — no half-configured server ever accepts a
 * payment. Secrets are read from the environment (injected by the secrets
 * manager in staging/prod), never hard-coded.
 */
const csv = (value: string): string[] =>
  value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  API_PORT: z.coerce.number().int().positive().default(8080),
  // Railway/Heroku/Render inject PORT; it takes precedence over API_PORT.
  PORT: z.coerce.number().int().positive().optional(),
  API_HOST: z.string().default("0.0.0.0"),
  CORS_ORIGINS: z.string().default("http://localhost:3000"),

  SUPABASE_REGION: z.literal("eu-west-1").default("eu-west-1"),
  // When set, the engine persists to Postgres/Supabase; otherwise in-memory.
  DATABASE_URL: z.string().optional(),

  DUKASTACK_API_KEYS: z.string().min(1, "At least one API key is required"),
  DUKASTACK_WEBHOOK_SIGNING_SECRET: z.string().min(32).optional(),
  DUKASTACK_TAKE_RATE_BPS: z.coerce.number().int().min(0).max(10_000).default(0),

  MPESA_ENVIRONMENT: z.enum(["sandbox", "production"]).default("sandbox"),
  MPESA_CONSUMER_KEY: z.string().default(""),
  MPESA_CONSUMER_SECRET: z.string().default(""),
  MPESA_SHORTCODE: z.string().default("174379"),
  MPESA_PASSKEY: z.string().default(""),
  MPESA_TRANSACTION_TYPE: z.enum(["paybill", "till"]).default("paybill"),
  // External-integration URLs are plain strings, not strictly `.url()`: a blank or
  // placeholder value on a not-yet-configured integration must never crash boot.
  // They're only exercised when M-Pesa/Todoku are actually used, and the provider
  // surfaces a clear error then.
  MPESA_CALLBACK_URL: z.string().min(1).default("https://api.dukastack.com/webhooks/mpesa/stk"),
  MPESA_CALLBACK_TOKEN: z.string().min(8).default("dev_callback_token_change_me"),

  MPESA_B2C_SHORTCODE: z.string().optional(),
  MPESA_B2C_INITIATOR_NAME: z.string().optional(),
  MPESA_B2C_SECURITY_CREDENTIAL: z.string().optional(),
  MPESA_B2C_RESULT_URL: z.string().optional(),
  MPESA_B2C_TIMEOUT_URL: z.string().optional(),

  PAYSTACK_SECRET_KEY: z.string().optional(),
  PAYSTACK_PUBLIC_KEY: z.string().optional(),

  TODOKU_API_BASE: z.string().min(1).default("https://todoku.kmv.internal"),
  TODOKU_API_KEY: z.string().default(""),
  TODOKU_DEFAULT_SENDER: z.string().default("DUKASTACK"),
});

export type Env = z.infer<typeof EnvSchema>;

export interface AppConfig {
  readonly env: Env["NODE_ENV"];
  readonly logLevel: Env["LOG_LEVEL"];
  readonly port: number;
  readonly host: string;
  readonly corsOrigins: string[];
  readonly apiKeys: string[];
  readonly webhookSigningSecret: string | undefined;
  readonly databaseUrl: string | undefined;
  readonly takeRateBps: number;
  readonly mpesa: {
    readonly environment: "sandbox" | "production";
    readonly consumerKey: string;
    readonly consumerSecret: string;
    readonly shortcode: string;
    readonly passkey: string;
    readonly transactionType: "paybill" | "till";
    readonly callbackUrl: string;
    readonly callbackToken: string;
    readonly b2c:
      | {
          readonly shortcode: string;
          readonly initiatorName: string;
          readonly securityCredential: string;
          readonly resultUrl: string;
          readonly timeoutUrl: string;
        }
      | undefined;
  };
  readonly paystack: { readonly secretKey: string; readonly publicKey: string } | undefined;
  readonly todoku: {
    readonly apiBase: string;
    readonly apiKey: string;
    readonly defaultSender: string;
  };
}

export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  const e = parsed.data;

  const b2c =
    e.MPESA_B2C_SHORTCODE &&
    e.MPESA_B2C_INITIATOR_NAME &&
    e.MPESA_B2C_SECURITY_CREDENTIAL &&
    e.MPESA_B2C_RESULT_URL &&
    e.MPESA_B2C_TIMEOUT_URL
      ? {
          shortcode: e.MPESA_B2C_SHORTCODE,
          initiatorName: e.MPESA_B2C_INITIATOR_NAME,
          securityCredential: e.MPESA_B2C_SECURITY_CREDENTIAL,
          resultUrl: e.MPESA_B2C_RESULT_URL,
          timeoutUrl: e.MPESA_B2C_TIMEOUT_URL,
        }
      : undefined;

  const paystack =
    e.PAYSTACK_SECRET_KEY && e.PAYSTACK_PUBLIC_KEY
      ? { secretKey: e.PAYSTACK_SECRET_KEY, publicKey: e.PAYSTACK_PUBLIC_KEY }
      : undefined;

  return {
    env: e.NODE_ENV,
    logLevel: e.LOG_LEVEL,
    port: e.PORT ?? e.API_PORT,
    host: e.API_HOST,
    corsOrigins: csv(e.CORS_ORIGINS),
    apiKeys: csv(e.DUKASTACK_API_KEYS),
    webhookSigningSecret: e.DUKASTACK_WEBHOOK_SIGNING_SECRET,
    databaseUrl: e.DATABASE_URL,
    takeRateBps: e.DUKASTACK_TAKE_RATE_BPS,
    mpesa: {
      environment: e.MPESA_ENVIRONMENT,
      consumerKey: e.MPESA_CONSUMER_KEY,
      consumerSecret: e.MPESA_CONSUMER_SECRET,
      shortcode: e.MPESA_SHORTCODE,
      passkey: e.MPESA_PASSKEY,
      transactionType: e.MPESA_TRANSACTION_TYPE,
      callbackUrl: e.MPESA_CALLBACK_URL,
      callbackToken: e.MPESA_CALLBACK_TOKEN,
      b2c,
    },
    paystack,
    todoku: {
      apiBase: e.TODOKU_API_BASE,
      apiKey: e.TODOKU_API_KEY,
      defaultSender: e.TODOKU_DEFAULT_SENDER,
    },
  };
}
