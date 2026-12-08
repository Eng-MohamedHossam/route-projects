import { createHash } from "node:crypto";

import { SiteHeader } from "@/components/layout/site-header";
import { SessionProvider } from "@/components/providers/session-provider";
import { getSession } from "@/lib/auth/session";

/**
 * Derives an opaque, non-authoritative session fingerprint. Hashing the verified
 * token means the value changes on login, logout, account switch, and session
 * replacement without exposing the token or user id to client code.
 */
function sessionKeyFor(token: string | undefined): string | null {
  if (!token) return null;
  return createHash("sha256")
    .update("freshcart.session-key:")
    .update(token)
    .digest("hex");
}

/**
 * Storefront shell. Keeps the full navigation on the homepage, catalog,
 * category, brand, and protected account routes.
 */
export default async function StoreLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();

  return (
    <SessionProvider
      isAuthenticated={Boolean(session)}
      sessionKey={sessionKeyFor(session?.token)}
    >
      <SiteHeader />
      {children}
    </SessionProvider>
  );
}
