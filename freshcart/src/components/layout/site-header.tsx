import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";

import { AccountMenu } from "@/components/layout/account-menu";
import { HeaderActions } from "@/components/layout/header-actions";
import { Logo } from "@/components/layout/logo";
import { MobileNav } from "@/components/layout/mobile-nav";
import { NavLinks } from "@/components/layout/nav-links";
import { SearchForm } from "@/components/layout/search-form";
import { getSession } from "@/lib/auth/session";

export async function SiteHeader() {
  const session = await getSession();
  const user = session?.user ?? null;

  return (
    <header className="sticky top-0 z-40">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-4 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <div className="bg-primary text-primary-foreground">
        <div className="mx-auto flex h-9 max-w-7xl items-center justify-center gap-2 px-4 text-[0.68rem] font-medium tracking-wide sm:justify-between sm:px-6 lg:px-8">
          <p className="inline-flex min-w-0 items-center gap-2">
            <Sparkles aria-hidden className="size-3.5 shrink-0 text-[#e8b27a]" />
            <span className="truncate sm:hidden">
              Thoughtfully picked essentials.
            </span>
            <span className="hidden truncate sm:inline">
              Thoughtfully picked essentials from the full Route catalogue.
            </span>
          </p>
          <Link
            href="/products"
            prefetch={false}
            className="hidden items-center gap-1.5 text-primary-foreground/80 transition-colors hover:text-primary-foreground sm:inline-flex"
          >
            Shop all products
            <ArrowRight aria-hidden className="size-3.5" />
          </Link>
        </div>
      </div>

      <div className="border-b border-border/70 bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[4.5rem] max-w-7xl items-center gap-3 px-4 sm:px-6 lg:gap-4 lg:px-8">
          <MobileNav user={user} />
          <Logo />

          <NavLinks className="ml-3 hidden shrink-0 md:flex" />

          <SearchForm className="ml-auto hidden w-full max-w-xs xl:flex xl:max-w-md" />

          <div className="ml-auto flex shrink-0 items-center gap-0.5 xl:ml-2">
            <AccountMenu user={user} />

            <HeaderActions />
          </div>
        </div>

        <div className="mx-auto max-w-7xl px-4 pb-4 sm:px-6 xl:hidden">
          <SearchForm id="mobile-header-search" />
        </div>
      </div>
    </header>
  );
}
