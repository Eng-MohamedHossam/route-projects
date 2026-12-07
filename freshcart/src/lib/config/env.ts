import "server-only";
import { z } from "zod";

const appOriginSchema = z
  .url()
  .refine((value) => {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  }, "must use http or https");

const envSchema = z.object({
  /**
   * Server-only upstream API. Never prefix with NEXT_PUBLIC_.
   */
  API_BASE_URL: z.url().default("https://ecommerce.routemisr.com"),
  /**
   * Canonical public origin of this app. Required at request time in
   * production (see assertSameOrigin / getPublicOrigin); optional in local
   * development, where the request origin is used instead.
   */
  APP_URL: appOriginSchema.optional(),
  NEXT_PUBLIC_APP_URL: appOriginSchema.optional(),
  /**
   * Dedicated server-only HMAC key for checkout correlation. Required in
   * production; missing or short values fail closed (card checkout is disabled
   * and confirmation is never returned).
   */
  CHECKOUT_CORRELATION_SECRET: z.string().optional(),
  /**
   * Optional checkout deadline override, in milliseconds. Parsed and clamped by
   * resolveCheckoutDeadlineMs; production defaults to 45 seconds.
   */
  CHECKOUT_REQUEST_DEADLINE_MS: z.string().optional(),
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join(", ");
  throw new Error(`Invalid environment configuration: ${issues}`);
}

const raw = parsed.data;
/**
 * Production must use the explicit server-side APP_URL. The public
 * NEXT_PUBLIC_* alias is a local-development fallback only.
 */
const configuredAppUrl =
  raw.NODE_ENV === "production"
    ? raw.APP_URL
    : (raw.APP_URL ?? raw.NEXT_PUBLIC_APP_URL);

/**
 * Normalise to a bare origin. A path/query in APP_URL is discarded so the
 * value can be compared safely with `Origin` headers and used for Stripe
 * return URLs.
 */
const appOrigin = configuredAppUrl
  ? new URL(configuredAppUrl).origin
  : null;

export const env = {
  API_BASE_URL: raw.API_BASE_URL.replace(/\/+$/, ""),
  APP_URL: appOrigin,
  CHECKOUT_CORRELATION_SECRET: raw.CHECKOUT_CORRELATION_SECRET,
  CHECKOUT_REQUEST_DEADLINE_MS: raw.CHECKOUT_REQUEST_DEADLINE_MS,
  IS_PRODUCTION: raw.NODE_ENV === "production",
  NODE_ENV: raw.NODE_ENV,
} as const;

/**
 * Production must declare its canonical origin. Request handlers fail closed
 * when this is missing, so a misconfigured deployment cannot fall back to the
 * attacker-controllable Host header. Kept as a runtime check (not a module
 * throw) so `next build` works without deployment secrets.
 */
export function requireAppOrigin(): string {
  if (!env.APP_URL) {
    throw new Error(
      "APP_URL must be configured in production (e.g. https://shop.example.com).",
    );
  }
  return env.APP_URL;
}
