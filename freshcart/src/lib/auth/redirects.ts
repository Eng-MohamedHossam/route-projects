/**
 * Normalises a `?next=` value so post-auth redirects can never leave the site.
 * Shared by server pages and client forms (no server-only imports).
 */
export const DEFAULT_AUTH_REDIRECT = "/account";

const AUTH_PREFIXES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
] as const;

export function safeNextPath(
  value: string | string[] | undefined | null,
  fallback = DEFAULT_AUTH_REDIRECT,
): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return fallback;

  // Must be a rooted, single-slash path. Reject protocol-relative URLs and
  // backslashes, which browsers may normalise into protocol-relative URLs.
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) {
    return fallback;
  }

  try {
    const url = new URL(raw, "https://freshcart.invalid");
    if (url.origin !== "https://freshcart.invalid") return fallback;

    const path = `${url.pathname}${url.search}${url.hash}`;
    if (
      AUTH_PREFIXES.some(
        (prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`),
      )
    ) {
      return fallback;
    }

    return path;
  } catch {
    return fallback;
  }
}
