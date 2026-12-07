"use client";

import Link from "next/link";
import { Heart } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { ProductGrid } from "@/components/shared/product-grid";
import { ProductGridSkeleton } from "@/components/shared/product-skeleton";
import { Button } from "@/components/ui/button";
import { useSessionExpiryRedirect } from "@/lib/query/action-errors";
import { useWishlist } from "@/lib/query/wishlist";

export function WishlistView() {
  const wishlist = useWishlist();

  useSessionExpiryRedirect(wishlist.error);

  if (wishlist.isLoading) {
    return <ProductGridSkeleton count={4} />;
  }

  if (wishlist.isError) {
    return (
      <ErrorState
        title="Your wishlist is taking a moment"
        description="We couldn't load your saved items just now. Try again, or keep browsing while we reconnect."
        action={
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-full px-5"
            onClick={() => void wishlist.refetch()}
          >
            Try again
          </Button>
        }
      />
    );
  }

  const products = wishlist.data?.data ?? [];
  const count = wishlist.data?.count ?? products.length;

  if (products.length === 0) {
    return (
      <EmptyState
        icon={Heart}
        title="Your wishlist is empty"
        description="Save products you love and they will be waiting here when you are ready."
        action={
          <Button asChild className="h-11 rounded-full px-5">
            <Link href="/products" prefetch={false}>
              Browse products
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    <section aria-labelledby="wishlist-items-heading">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
        <h2
          id="wishlist-items-heading"
          className="font-heading text-2xl font-semibold text-forest"
        >
          Saved items
        </h2>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {count} {count === 1 ? "product" : "products"} saved
        </p>
      </div>

      <ProductGrid
        products={products}
        emptyTitle="Your wishlist is empty"
        emptyDescription="Save products you love and they will be waiting here when you are ready."
      />
    </section>
  );
}
