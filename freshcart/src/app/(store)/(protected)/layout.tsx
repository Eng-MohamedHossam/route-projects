import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { safeNextPath } from "@/lib/auth/redirects";
import { getSession } from "@/lib/auth/session";

/**
 * Authenticated pages are account-specific and must never be indexed. Child
 * pages may still override `robots`; the order routes declare the same value.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Server-side authorisation for every protected page. Proxy redirects are only
 * a fast path; this layout always re-verifies the token with the API.
 */
export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) {
    const requestHeaders = await headers();
    const path = safeNextPath(
      requestHeaders.get("x-freshcart-path"),
      "/",
    );
    redirect(`/login?next=${encodeURIComponent(path)}`);
  }

  return <>{children}</>;
}
