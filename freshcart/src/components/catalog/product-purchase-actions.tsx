"use client";

import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Heart, Loader2, ShoppingBag } from "lucide-react";
import { toast } from "sonner";

import { useSession } from "@/components/providers/session-provider";
import { Button } from "@/components/ui/button";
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

interface ProductPurchaseActionsProps {
  productId: string;
  title: string;
  quantity: number;
}

export function ProductPurchaseActions({
  productId,
  title,
  quantity,
}: ProductPurchaseActionsProps) {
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
    (line) => line.product?._id === productId || line.product?.id === productId,
  );
  const inCart = cartLine?.count ?? 0;
  const soldOut = quantity <= 0;
  const atLimit = !soldOut && inCart >= quantity;
  const isWishlisted =
    wishlist.data?.data.some((item) => item._id === productId) ?? false;
  const wishlistPending =
    addToWishlist.isPending || removeFromWishlist.isPending;

  function handleAddToCart() {
    if (!isAuthenticated) {
      redirectToLogin(router, queryClient);
      return;
    }

    addToCart.mutate(productId, {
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
      removeFromWishlist.mutate(productId, {
        onSuccess: () => toast.success("Removed from wishlist."),
        onError: (error) =>
          onError(error, {
            fallback: "We couldn't update your wishlist.",
          }),
      });
      return;
    }

    addToWishlist.mutate(
      { productId },
      {
        onSuccess: () => toast.success("Saved to wishlist."),
        onError: (error) =>
          onError(error, {
            fallback: "We couldn't update your wishlist.",
          }),
      },
    );
  }

  return (
    <div className="mt-8">
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button
          type="button"
          onClick={handleAddToCart}
          disabled={soldOut || atLimit || addToCart.isPending}
          aria-busy={addToCart.isPending || undefined}
          aria-label={
            soldOut
              ? `${title} is sold out`
              : atLimit
                ? `Maximum available quantity of ${title} is already in your cart`
                : `Add ${title} to cart`
          }
          aria-describedby="purchase-availability-note"
          className="h-12 flex-1 rounded-full text-sm font-semibold"
        >
          {addToCart.isPending ? (
            <Loader2 aria-hidden className="size-4 animate-spin" />
          ) : (
            <ShoppingBag aria-hidden className="size-4" />
          )}
          {soldOut
            ? "Sold out"
            : atLimit
              ? "Maximum quantity in cart"
              : addToCart.isPending
                ? "Adding…"
                : "Add to cart"}
        </Button>

        <Button
          type="button"
          variant="outline"
          onClick={handleWishlist}
          disabled={wishlistPending}
          aria-busy={wishlistPending || undefined}
          aria-pressed={isWishlisted}
          aria-label={
            isWishlisted
              ? `Remove ${title} from wishlist`
              : `Save ${title} to wishlist`
          }
          aria-describedby="purchase-availability-note"
          className="h-12 flex-1 rounded-full text-sm font-semibold"
        >
          {wishlistPending ? (
            <Loader2 aria-hidden className="size-4 animate-spin" />
          ) : (
            <Heart
              aria-hidden
              className={cn("size-4", isWishlisted && "fill-current")}
            />
          )}
          {isWishlisted ? "Saved to wishlist" : "Add to wishlist"}
        </Button>
      </div>

      <p
        id="purchase-availability-note"
        className="mt-3 text-xs leading-relaxed text-muted-foreground"
      >
        {soldOut ? "This item is currently out of stock. " : null}
        {atLimit
          ? `You already have the maximum available quantity (${quantity}) in your cart. `
          : inCart > 0
            ? `You have ${inCart} ${inCart === 1 ? "unit" : "units"} in your cart. `
            : null}
        Stock is checked again when you add an item or change quantities in your
        cart.
      </p>
    </div>
  );
}
