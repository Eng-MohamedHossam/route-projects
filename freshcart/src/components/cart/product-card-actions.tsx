"use client";

import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  Heart,
  Loader2,
  ShoppingBag,
} from "lucide-react";
import { toast } from "sonner";

import { useSession } from "@/components/providers/session-provider";
import {
  redirectToLogin,
  useActionErrorHandler,
} from "@/lib/query/action-errors";
import { useAddToCart, useCart } from "@/lib/query/cart";
import {
  useAddToWishlist,
  useRemoveFromWishlist,
  useWishlist,
} from "@/lib/query/wishlist";
import { cn } from "@/lib/utils";
import type { Product } from "@/types/api";

interface ProductCardActionsProps {
  product: Product;
}

export function ProductCardActions({ product }: ProductCardActionsProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useSession();
  const cart = useCart();
  const wishlist = useWishlist();
  const addToCart = useAddToCart();
  const addToWishlist = useAddToWishlist();
  const removeFromWishlist = useRemoveFromWishlist();
  const onError = useActionErrorHandler();

  const cartLine = cart.data?.data.products.find(
    (line) =>
      line.product?._id === product._id || line.product?.id === product._id,
  );
  const inCart = cartLine?.count ?? 0;
  const soldOut = product.quantity <= 0;
  const atLimit = !soldOut && inCart >= product.quantity;
  const canAdd = !soldOut && !atLimit;
  const isWishlisted =
    wishlist.data?.data.some((item) => item._id === product._id) ?? false;
  const wishlistPending =
    addToWishlist.isPending || removeFromWishlist.isPending;

  function handleAddToCart() {
    if (!isAuthenticated) {
      redirectToLogin(router, queryClient);
      return;
    }

    addToCart.mutate(product._id, {
      onSuccess: () => toast.success("Added to cart."),
      onError: (error) =>
        onError(error, {
          fallback: "We couldn't add that item to your cart.",
          invalidateCart: true,
        }),
    });
  }

  function handleWishlist() {
    if (!isAuthenticated) {
      redirectToLogin(router, queryClient);
      return;
    }

    if (isWishlisted) {
      removeFromWishlist.mutate(product._id, {
        onSuccess: () => toast.success("Removed from wishlist."),
        onError: (error) =>
          onError(error, {
            fallback: "We couldn't update your wishlist.",
          }),
      });
      return;
    }

    addToWishlist.mutate(
      { productId: product._id, product },
      {
        onSuccess: () => toast.success("Saved to wishlist."),
        onError: (error) =>
          onError(error, {
            fallback: "We couldn't update your wishlist.",
          }),
      },
    );
  }

  const addLabel = soldOut
    ? "Sold out"
    : atLimit
      ? "Maximum stock already in cart"
      : `Add ${product.title} to cart`;

  return (
    <>
      <button
        type="button"
        aria-label={
          isWishlisted
            ? `Remove ${product.title} from wishlist`
            : `Save ${product.title} to wishlist`
        }
        aria-pressed={isWishlisted}
        aria-busy={wishlistPending || undefined}
        title={isWishlisted ? "Remove from wishlist" : "Save to wishlist"}
        disabled={wishlistPending}
        onClick={handleWishlist}
        className="absolute top-3 right-3 z-10 grid size-11 place-items-center rounded-full border border-border/70 bg-background/95 text-forest shadow-sm backdrop-blur transition-colors hover:border-terracotta/40 hover:text-terracotta disabled:opacity-60"
      >
        {wishlistPending ? (
          <Loader2 aria-hidden className="size-4 animate-spin" />
        ) : (
          <Heart
            aria-hidden
            className={cn("size-4", isWishlisted && "fill-current")}
          />
        )}
      </button>

      <button
        type="button"
        aria-label={addLabel}
        aria-busy={addToCart.isPending || undefined}
        title={
          soldOut
            ? "Sold out"
            : atLimit
              ? "Maximum available quantity is already in your cart"
              : "Add to cart"
        }
        disabled={!canAdd || addToCart.isPending}
        onClick={handleAddToCart}
        className="absolute right-3 bottom-3 z-10 grid size-11 place-items-center rounded-full bg-primary text-primary-foreground shadow-md transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {addToCart.isPending ? (
          <Loader2 aria-hidden className="size-4 animate-spin" />
        ) : (
          <ShoppingBag aria-hidden className="size-4" />
        )}
      </button>
    </>
  );
}
