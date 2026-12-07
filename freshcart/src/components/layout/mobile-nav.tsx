"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Heart,
  Menu,
  ShoppingBag,
  UserRound,
} from "lucide-react";

import { LogoutButton } from "@/components/auth/logout-button";
import { Logo } from "@/components/layout/logo";
import { NavLinks } from "@/components/layout/nav-links";
import { SearchForm } from "@/components/layout/search-form";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cartItemCount } from "@/lib/cart/summary";
import { initialsOf } from "@/lib/format";
import { useSessionExpiryRedirect } from "@/lib/query/action-errors";
import { useCart } from "@/lib/query/cart";
import { useWishlist } from "@/lib/query/wishlist";
import type { SessionUser } from "@/types/api";

const accountLinks = [
  { href: "/wishlist", label: "Wishlist", icon: Heart },
  { href: "/cart", label: "Cart", icon: ShoppingBag },
] as const;

interface MobileNavProps {
  user: SessionUser | null;
}

export function MobileNav({ user }: MobileNavProps) {
  const [open, setOpen] = useState(false);
  const cart = useCart();
  const wishlist = useWishlist();
  useSessionExpiryRedirect(cart.error ?? wishlist.error);

  const cartCount = cartItemCount(cart.data?.data);
  const wishlistCount = wishlist.data?.count ?? 0;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-10 rounded-full md:hidden"
          aria-label="Open menu"
        >
          <Menu aria-hidden className="size-5" />
        </Button>
      </SheetTrigger>

      <SheetContent
        side="right"
        className="w-[min(90vw,23rem)] gap-0 border-border/80 bg-background p-0"
      >
        <SheetHeader className="border-b border-border/70 px-5 py-5">
          <SheetTitle className="sr-only">FreshCart menu</SheetTitle>
          <SheetDescription className="sr-only">
            Browse FreshCart, search the catalogue, and open your account.
          </SheetDescription>
          <Logo />
        </SheetHeader>

        <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-4 py-5">
          <SearchForm id="mobile-menu-search" />

          <NavLinks vertical />

          <div className="border-t border-border/70 pt-4">
            <p className="px-4 text-[0.65rem] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
              Your account
            </p>

            {user ? (
              <div className="mt-3 flex items-center gap-3 rounded-2xl bg-secondary/70 px-4 py-3">
                <span
                  aria-hidden
                  className="grid size-10 place-items-center rounded-full bg-primary text-[0.7rem] font-bold text-primary-foreground"
                >
                  {initialsOf(user.name)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-forest">
                    {user.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {user.email ?? "Signed in"}
                  </p>
                </div>
              </div>
            ) : null}

            <ul className="mt-2 space-y-1">
              {user ? (
                <li>
                  <Link
                    href="/account"
                    prefetch={false}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium text-forest transition-colors hover:bg-muted"
                  >
                    <UserRound
                      aria-hidden
                      className="size-4 text-muted-foreground"
                    />
                    My account
                  </Link>
                </li>
              ) : (
                <li>
                  <Link
                    href="/login"
                    prefetch={false}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium text-forest transition-colors hover:bg-muted"
                  >
                    <UserRound
                      aria-hidden
                      className="size-4 text-muted-foreground"
                    />
                    Sign in
                  </Link>
                </li>
              )}

              {accountLinks.map(({ href, label, icon: Icon }) => {
                const count = href === "/wishlist" ? wishlistCount : cartCount;

                return (
                  <li key={href}>
                    <Link
                      href={href}
                      prefetch={false}
                      onClick={() => setOpen(false)}
                      className="flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium text-forest transition-colors hover:bg-muted"
                    >
                      <Icon aria-hidden className="size-4 text-muted-foreground" />
                      <span className="flex-1">{label}</span>
                      {count > 0 ? (
                        <span
                          aria-label={`${count} items`}
                          className="grid h-5 min-w-5 place-items-center rounded-full bg-terracotta px-1.5 text-[0.65rem] font-bold text-terracotta-foreground"
                        >
                          {count > 99 ? "99+" : count}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>

            {user ? (
              <LogoutButton
                variant="ghost"
                className="mt-2 h-11 w-full justify-start px-4"
                onSignedOut={() => setOpen(false)}
              />
            ) : null}
          </div>

          <Button asChild className="mt-auto h-11 rounded-full px-5">
            <Link href="/products" prefetch={false}>
              Shop all products
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
