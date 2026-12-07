/**
 * Shared cookie names. Kept free of server-only imports so proxy.ts and client
 * code can reference the same constants.
 */
export const TOKEN_COOKIE = "fc_token";
export const USER_COOKIE = "fc_user";

/** Mirrors the upstream JWT lifetime (90 days). */
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 90;

export interface SessionHint {
  /** Verified user id. A hint is only applied when this matches the token. */
  id: string;
  /** Display name; may override the token's name for rendering only. */
  name: string;
  /** Display metadata only. Never used for authorization decisions. */
  role: string;
  email?: string;
  phone?: string;
}

export const PROTECTED_PREFIXES = [
  "/cart",
  "/wishlist",
  "/checkout",
  "/account",
  "/allorders",
] as const;
