"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CircleAlert,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { ProductImage } from "@/components/shared/product-image";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cartItemCount, cartLineTotal } from "@/lib/cart/summary";
import { formatPrice } from "@/lib/format";
import { readCheckoutMarker } from "@/lib/orders/checkout-marker";
import { useSessionExpiryRedirect, useActionErrorHandler } from "@/lib/query/action-errors";
import {
  useCart,
  useClearCart,
  useRemoveCartItem,
  useUpdateCartItem,
} from "@/lib/query/cart";
import { cn } from "@/lib/utils";
import type { CartItem } from "@/types/api";

function stockFor(item: CartItem): number | null {
  const value = item.product?.quantity;
  return typeof value === "number" &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value >= 0
    ? value
    : null;
}

function CartSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-busy>
      {[0, 1].map((key) => (
        <div
          key={key}
          className="flex gap-4 rounded-3xl border border-border/70 bg-card p-4 sm:p-5"
        >
          <Skeleton className="size-24 shrink-0 rounded-2xl" />
          <div className="min-w-0 flex-1 space-y-3">
            <Skeleton className="h-3 w-20 rounded-full" />
            <Skeleton className="h-5 w-3/4 rounded-full" />
            <Skeleton className="h-4 w-24 rounded-full" />
            <Skeleton className="h-10 w-40 rounded-full" />
          </div>
        </div>
      ))}
      <span className="sr-only">Loading your cart…</span>
    </div>
  );
}

interface QuantityControlProps {
  item: CartItem;
  pending: boolean;
  onChange: (count: number) => void;
}

function QuantityControl({ item, pending, onChange }: QuantityControlProps) {
  const stock = stockFor(item);
  // The parent remounts this control with a key derived from the authoritative
  // count, so the draft never needs to sync from props in an effect.
  const [value, setValue] = useState(String(item.count));

  const disabled = pending || stock === null || stock === 0;
  const canDecrease = !disabled && item.count > 1;
  const canIncrease =
    !disabled && stock !== null && stock > 0 && item.count < stock;

  function commit() {
    const next = Number(value);
    if (!Number.isInteger(next) || next < 1) {
      setValue(String(item.count));
      toast.error("Enter a whole number of at least 1.");
      return;
    }
    if (stock !== null && next > stock) {
      setValue(String(item.count));
      toast.error(
        `Only ${stock} ${stock === 1 ? "unit is" : "units are"} available.`,
      );
      return;
    }
    if (next === item.count) {
      setValue(String(item.count));
      return;
    }
    onChange(next);
  }

  return (
    <div className="inline-flex items-center rounded-full border border-border bg-background p-1">
      <Button
        type="button"
        size="icon"
        variant="ghost"
        aria-label={`Decrease quantity of ${item.product.title}`}
        className="size-9 rounded-full"
        disabled={!canDecrease}
        onClick={() => onChange(item.count - 1)}
      >
        <Minus aria-hidden className="size-3.5" />
      </Button>

      <Input
        type="number"
        inputMode="numeric"
        min={1}
        max={stock ?? undefined}
        step={1}
        value={value}
        disabled={disabled}
        aria-label={`Quantity of ${item.product.title}`}
        className="h-9 w-12 border-0 bg-transparent px-0 text-center text-sm font-semibold shadow-none focus-visible:ring-0"
        onChange={(event) => setValue(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
          }
        }}
      />

      <Button
        type="button"
        size="icon"
        variant="ghost"
        aria-label={`Increase quantity of ${item.product.title}`}
        className="size-9 rounded-full"
        disabled={!canIncrease}
        onClick={() => onChange(item.count + 1)}
      >
        <Plus aria-hidden className="size-3.5" />
      </Button>
    </div>
  );
}

interface CartRowProps {
  item: CartItem;
  pending: boolean;
  updatePending: boolean;
  removePending: boolean;
  onUpdate: (count: number) => void;
  onRemove: () => void;
}

function CartRow({
  item,
  pending,
  updatePending,
  removePending,
  onUpdate,
  onRemove,
}: CartRowProps) {
  const stock = stockFor(item);
  const unavailable = stock === null || stock === 0;
  const overStock = stock !== null && stock > 0 && item.count > stock;
  const productHref = `/products/${item.product._id}`;

  return (
    <li className="flex gap-4 rounded-3xl border border-border/70 bg-card p-4 sm:gap-5 sm:p-5">
      <Link
        href={productHref}
        prefetch={false}
        className="shrink-0 rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
        aria-label={`View ${item.product.title}`}
      >
        <ProductImage
          src={item.product.imageCover}
          alt={item.product.title}
          sizes="96px"
          className="size-24 rounded-2xl sm:size-28"
          imageClassName="p-2 object-contain"
        />
      </Link>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[0.62rem] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
              {item.product.brand?.name ?? "FreshCart"}
            </p>
            <Link
              href={productHref}
              prefetch={false}
              className="mt-1 block rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <h2 className="line-clamp-2 font-heading text-base leading-snug font-semibold text-forest hover:text-terracotta sm:text-lg">
                {item.product.title}
              </h2>
            </Link>
            <p className="mt-1 text-xs text-muted-foreground">
              {formatPrice(item.price)} each
            </p>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Remove ${item.product.title} from cart`}
            className="size-10 shrink-0 rounded-full text-muted-foreground hover:text-destructive"
            disabled={pending}
            onClick={onRemove}
          >
            {removePending ? (
              <Loader2 aria-hidden className="size-4 animate-spin" />
            ) : (
              <Trash2 aria-hidden className="size-4" />
            )}
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <QuantityControl
              key={`${item.product._id}-${item.count}`}
              item={item}
              pending={pending}
              onChange={onUpdate}
            />
            {updatePending ? (
              <span
                role="status"
                className="inline-flex items-center gap-1 text-xs text-muted-foreground"
              >
                <Loader2 aria-hidden className="size-3.5 animate-spin" />
                Updating…
              </span>
            ) : null}
          </div>

          <p className="font-heading text-lg font-semibold text-forest">
            {formatPrice(cartLineTotal(item))}
          </p>
        </div>

        {unavailable ? (
          <p className="text-xs font-medium text-terracotta">
            This item is currently unavailable. Remove it to continue.
          </p>
        ) : overStock ? (
          <p className="text-xs font-medium text-terracotta">
            Only {stock} available. Reduce the quantity or remove this item.
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            {stock} available in stock.
          </p>
        )}
      </div>
    </li>
  );
}

export function CartView() {
  const cartQuery = useCart();
  const updateItem = useUpdateCartItem();
  const removeItem = useRemoveCartItem();
  const clearCart = useClearCart();
  const onError = useActionErrorHandler();
  const [clearOpen, setClearOpen] = useState(false);
  const [showPaymentNotice, setShowPaymentNotice] = useState(false);

  useSessionExpiryRedirect(cartQuery.error);

  useEffect(() => {
    const timer = setTimeout(() => {
      const marker = readCheckoutMarker();
      setShowPaymentNotice(Boolean(marker?.attempts.length));
    }, 0);

    return () => clearTimeout(timer);
  }, []);

  const cart = cartQuery.data?.data;
  const products = cart?.products ?? [];
  const units = cartItemCount(cart);

  const updatingId = updateItem.isPending
    ? updateItem.variables?.productId
    : undefined;
  const removingId = removeItem.isPending
    ? removeItem.variables
    : undefined;

  function handleUpdate(productId: string, count: number) {
    updateItem.mutate(
      { productId, count },
      {
        onError: (error) =>
          onError(error, {
            fallback: "We couldn't update that quantity.",
            invalidateCart: true,
          }),
      },
    );
  }

  function handleRemove(item: CartItem) {
    removeItem.mutate(item.product._id, {
      onSuccess: () => toast.success(`${item.product.title} removed from cart.`),
      onError: (error) =>
        onError(error, {
          fallback: "We couldn't remove that item.",
        }),
    });
  }

  function handleClear() {
    clearCart.mutate(undefined, {
      onSuccess: () => {
        setClearOpen(false);
        toast.success("Your cart is now empty.");
      },
      onError: (error) =>
        onError(error, {
          fallback: "We couldn't clear your cart.",
        }),
    });
  }

  if (cartQuery.isLoading) return <CartSkeleton />;

  if (cartQuery.isError) {
    return (
      <ErrorState
        title="Your cart is taking a moment"
        description="We couldn't load your cart just now. Try again, or keep browsing while we reconnect."
        action={
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-full px-5"
            onClick={() => void cartQuery.refetch()}
          >
            Try again
          </Button>
        }
      />
    );
  }

  if (products.length === 0) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title="Your cart is empty"
        description="Add a few essentials from the catalogue and they will appear here, ready for the next phase of the journey."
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
    <div className="space-y-6">
      {showPaymentNotice ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-3xl border border-border/70 bg-secondary/40 p-4 text-sm text-forest/75"
        >
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-terracotta" />
          <p>
            If you cancelled or did not finish a card payment, your cart is
            still here and unchanged. If you completed a payment, check{" "}
            <Link
              href="/allorders"
              prefetch={false}
              className="font-semibold text-forest underline-offset-4 hover:underline"
            >
              your orders
            </Link>{" "}
            before trying again; a Stripe redirect alone is never treated as
            confirmation.
          </p>
        </div>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <section aria-labelledby="cart-items-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <h2
            id="cart-items-heading"
            className="font-heading text-2xl font-semibold text-forest"
          >
            Your items
          </h2>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {units} {units === 1 ? "unit" : "units"} across {products.length}{" "}
            {products.length === 1 ? "product" : "products"}
          </p>
        </div>

        <ul className="space-y-4">
          {products.map((item) => {
            const productId = item.product._id;
            const isUpdating = updatingId === productId;
            const isRemoving = removingId === productId;

            return (
              <CartRow
                key={item._id ?? productId}
                item={item}
                pending={
                  updateItem.isPending ||
                  removeItem.isPending ||
                  clearCart.isPending
                }
                updatePending={isUpdating}
                removePending={isRemoving}
                onUpdate={(count) => handleUpdate(productId, count)}
                onRemove={() => handleRemove(item)}
              />
            );
          })}
        </ul>
      </section>

      <aside
        aria-labelledby="cart-summary-heading"
        className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6 lg:sticky lg:top-28"
      >
        <h2
          id="cart-summary-heading"
          className="font-heading text-xl font-semibold text-forest"
        >
          Cart summary
        </h2>

        <dl className="mt-5 space-y-3 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">Items</dt>
            <dd className="font-medium text-forest">
              {units} {units === 1 ? "unit" : "units"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">Shipping and taxes</dt>
            <dd className="text-right text-xs text-muted-foreground">
              Calculated at checkout
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-border/70 pt-4">
            <dt className="font-semibold text-forest">Subtotal</dt>
            <dd
              className="font-heading text-2xl font-semibold text-forest"
              aria-live="polite"
            >
              {formatPrice(cart?.totalCartPrice ?? 0)}
            </dd>
          </div>
        </dl>

        <Button asChild className="mt-6 h-11 w-full rounded-full px-5">
          <Link href="/checkout" prefetch={false}>
            Proceed to checkout
          </Link>
        </Button>

        <Button
          asChild
          variant="outline"
          className="mt-2 h-10 w-full rounded-full"
        >
          <Link href="/products" prefetch={false}>
            Continue shopping
          </Link>
        </Button>

        <Dialog open={clearOpen} onOpenChange={setClearOpen}>
          <DialogTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              className="mt-2 h-10 w-full rounded-full text-muted-foreground hover:text-destructive"
              disabled={clearCart.isPending}
            >
              Clear cart
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Clear your cart?</DialogTitle>
              <DialogDescription>
                This removes every item from your cart. You can add products
                again at any time.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" className="h-10">
                  Keep items
                </Button>
              </DialogClose>
              <Button
                type="button"
                variant="destructive"
                className={cn("h-10")}
                disabled={clearCart.isPending}
                onClick={handleClear}
              >
                {clearCart.isPending ? (
                  <Loader2 aria-hidden className="size-4 animate-spin" />
                ) : null}
                {clearCart.isPending ? "Clearing…" : "Clear cart"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          Stock is re-checked whenever quantities change. Availability can
          change while items are in your cart.
        </p>
      </aside>
      </div>
    </div>
  );
}
