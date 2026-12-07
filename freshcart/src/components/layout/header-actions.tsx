"use client";

import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Heart, ShoppingBag } from "lucide-react";

import { cartItemCount } from "@/lib/cart/summary";
import { useSessionExpiryRedirect } from "@/lib/query/action-errors";
import { useCart } from "@/lib/query/cart";
import { useWishlist } from "@/lib/query/wishlist";
import { cn } from "@/lib/utils";

interface HeaderActionProps {
  href: string;
  label: string;
  icon: LucideIcon;
  count: number;
  className?: string;
}

function HeaderAction({
  href,
  label,
  icon: Icon,
  count,
  className,
}: HeaderActionProps) {
  const showCount = count > 0;
  const accessibleLabel = showCount
    ? `${label}, ${count} ${count === 1 ? "item" : "items"}`
    : label;

  return (
    <Link
      href={href}
      prefetch={false}
      aria-label={accessibleLabel}
      className={cn(
        "relative grid size-10 place-items-center rounded-full border border-transparent text-forest transition-colors hover:border-border hover:bg-card",
        className,
      )}
    >
      <Icon aria-hidden className="size-5" />
      {showCount ? (
        <span
          aria-hidden
          className="absolute -top-0.5 -right-0.5 grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-terracotta px-1 text-[0.6rem] font-bold text-terracotta-foreground"
        >
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}

export function HeaderActions() {
  const cart = useCart();
  const wishlist = useWishlist();
  useSessionExpiryRedirect(cart.error ?? wishlist.error);

  const cartCount = cartItemCount(cart.data?.data);
  const wishlistCount = wishlist.data?.count ?? 0;

  return (
    <>
      <HeaderAction
        href="/wishlist"
        label="Wishlist"
        icon={Heart}
        count={wishlistCount}
        className="hidden sm:grid"
      />
      <HeaderAction
        href="/cart"
        label="Cart"
        icon={ShoppingBag}
        count={cartCount}
      />
    </>
  );
}
