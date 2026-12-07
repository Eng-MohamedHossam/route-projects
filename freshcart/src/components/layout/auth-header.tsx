import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { Logo } from "@/components/layout/logo";

/**
 * Minimal header for the authentication routes. It intentionally omits the
 * storefront navigation, search, and account actions so the forms stay the
 * focus of the page.
 */
export function AuthHeader() {
  return (
    <header className="border-b border-border/70 bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-4 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:h-20 sm:px-6 lg:px-8">
        <Logo className="shrink-0" />

        <Link
          href="/"
          prefetch={false}
          className="group inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-border/80 bg-card/60 px-3 text-xs font-semibold whitespace-nowrap text-forest transition-colors hover:border-primary/30 hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
        >
          <ArrowLeft
            aria-hidden
            className="size-4 text-terracotta transition-transform duration-200 group-hover:-translate-x-0.5"
          />
          Back to store
        </Link>
      </div>
    </header>
  );
}
