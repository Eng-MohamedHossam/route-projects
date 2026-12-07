import Link from "next/link";

import { Button } from "@/components/ui/button";

/** Shared 404 body used by the storefront and root not-found boundaries. */
export function NotFoundContent() {
  return (
    <main className="grid min-h-[60vh] place-items-center px-6 py-16">
      <div className="max-w-md text-center">
        <p className="text-sm font-semibold tracking-[0.18em] text-terracotta uppercase">
          404
        </p>
        <h1 className="mt-3 font-heading text-4xl font-semibold tracking-tight text-forest">
          We couldn&apos;t find that page.
        </h1>
        <p className="mt-4 text-muted-foreground">
          The link may be broken, or the page may have moved. Let&apos;s get you
          back to the store.
        </p>
        <Button asChild className="mt-8 h-11 px-6">
          <Link href="/">Back to FreshCart</Link>
        </Button>
      </div>
    </main>
  );
}
