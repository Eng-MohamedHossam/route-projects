import { SiteHeader } from "@/components/layout/site-header";
import { SessionProvider } from "@/components/providers/session-provider";
import { getSession } from "@/lib/auth/session";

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
    <SessionProvider isAuthenticated={Boolean(session)}>
      <SiteHeader />
      {children}
    </SessionProvider>
  );
}
