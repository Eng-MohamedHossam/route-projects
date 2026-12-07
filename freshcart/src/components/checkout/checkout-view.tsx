"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Loader2,
  MapPin,
  PackageCheck,
  ShieldCheck,
  Truck,
  Wallet,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormAlert } from "@/components/auth/form-alert";
import { FormField } from "@/components/auth/form-field";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiClientError } from "@/lib/api/browser-client";
import { cartItemCount, cartLineTotal } from "@/lib/cart/summary";
import { readAvailableStock } from "@/lib/cart/stock";
import { formatPrice } from "@/lib/format";
import {
  isUnauthorized,
  useActionErrorHandler,
  useSessionExpiryRedirect,
} from "@/lib/query/action-errors";
import { useCart } from "@/lib/query/cart";
import { queryKeys } from "@/lib/query/keys";
import { useAddresses } from "@/lib/query/addresses";
import {
  useCreateCashOrder,
  useCreateCheckoutSession,
} from "@/lib/query/orders";
import {
  type CheckoutMarker,
} from "@/lib/orders/checkout";
import {
  readCheckoutMarker,
  writeCheckoutMarker,
} from "@/lib/orders/checkout-marker";
import {
  checkoutAddressFormSchema,
  type CheckoutAddressFormValues,
} from "@/lib/validation/checkout";
import type { Address, Order } from "@/types/api";

type PaymentMethod = "cash" | "card";

type CheckoutProblem =
  | "session_unknown"
  | "order_unknown"
  | "cart_changed"
  | "in_progress";

const ESTIMATED_TAX = 20;
const ESTIMATED_SHIPPING = 100;

function CheckoutSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="space-y-6">
        <Skeleton className="h-40 rounded-3xl" />
        <Skeleton className="h-44 rounded-3xl" />
        <Skeleton className="h-12 rounded-full" />
      </div>
      <Skeleton className="h-80 rounded-3xl" />
    </div>
  );
}

function OrderPlaced({ order }: { order: Order }) {
  return (
    <div className="mx-auto max-w-2xl rounded-3xl border border-primary/20 bg-primary/5 p-6 text-center sm:p-10">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground">
        <CheckCircle2 aria-hidden className="size-7" />
      </span>
      <h2 className="mt-5 font-heading text-2xl font-semibold text-forest">
        Order placed
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-forest/75">
        Your cash-on-delivery order was created. Pay the courier when your order
        arrives.
      </p>

      <dl className="mx-auto mt-6 grid max-w-md gap-3 rounded-2xl border border-border/70 bg-card p-4 text-left text-sm">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted-foreground">Order reference</dt>
          <dd className="font-mono text-xs font-semibold text-forest">
            {order._id}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted-foreground">Total</dt>
          <dd className="font-heading text-xl font-semibold text-forest">
            {formatPrice(order.totalOrderPrice)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted-foreground">Payment</dt>
          <dd className="font-medium text-forest">Cash on delivery</dd>
        </div>
      </dl>

      <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
        <Button asChild className="h-11 rounded-full px-5">
          <Link href="/allorders" prefetch={false}>
            View my orders
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-11 rounded-full px-5">
          <Link href="/products" prefetch={false}>
            Continue shopping
          </Link>
        </Button>
      </div>
    </div>
  );
}

export function CheckoutView() {
  const queryClient = useQueryClient();
  const cartQuery = useCart();
  const addressesQuery = useAddresses();
  const cashOrder = useCreateCashOrder();
  const sessionMutation = useCreateCheckoutSession();
  const onActionError = useActionErrorHandler();

  useSessionExpiryRedirect(cartQuery.error);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [formError, setFormError] = useState<string | null>(null);
  const [problem, setProblem] = useState<CheckoutProblem | null>(null);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const [marker, setMarker] = useState<CheckoutMarker | null>(null);
  const [markerLoaded, setMarkerLoaded] = useState(false);
  const [reentryConfirmed, setReentryConfirmed] = useState(false);
  const [uncertainSession, setUncertainSession] = useState(false);
  const submittingRef = useRef(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutAddressFormValues>({
    resolver: zodResolver(checkoutAddressFormSchema),
    defaultValues: {
      name: "",
      details: "",
      phone: "",
      city: "",
      postalCode: "",
    },
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setMarker(readCheckoutMarker());
      setMarkerLoaded(true);
    }, 0);

    return () => clearTimeout(timer);
  }, []);

  const cart = cartQuery.data?.data;
  const products = cart?.products ?? [];
  const units = cartItemCount(cart);
  const subtotal = cart?.totalCartPrice ?? 0;
  const estimatedTotal = subtotal + ESTIMATED_TAX + ESTIMATED_SHIPPING;

  const addresses: Address[] = addressesQuery.data?.data ?? [];
  const stockIssue = products.find((item) => {
    const available = readAvailableStock(item.product);
    return available === null || available <= 0 || item.count > available;
  });

  // Card checkout stays blocked until the signed marker has loaded and, if a
  // previous attempt is recorded, the shopper explicitly acknowledges it. This
  // prevents an accidental second payable Stripe session after a redirect.
  const hasPreviousAttempt =
    uncertainSession || (marker?.attempts.length ?? 0) > 0;
  const reentryWarning =
    markerLoaded && paymentMethod === "card" && hasPreviousAttempt;
  const cardBlocked =
    paymentMethod === "card" &&
    (!markerLoaded || (hasPreviousAttempt && !reentryConfirmed));

  const busy =
    cashOrder.isPending ||
    sessionMutation.isPending ||
    isSubmitting ||
    redirecting;

  function applyAddress(address: Address) {
    reset({
      name: address.name ?? "",
      details: address.details ?? "",
      phone: address.phone ?? "",
      city: address.city ?? "",
      postalCode: "",
    });
    setFormError(null);
  }

  async function placeOrder(values: CheckoutAddressFormValues) {
    if (submittingRef.current) return;

    if (paymentMethod === "card" && hasPreviousAttempt && !reentryConfirmed) {
      setFormError(
        "Review the previous payment attempt warning before starting another card payment.",
      );
      return;
    }

    submittingRef.current = true;
    setFormError(null);
    setProblem(null);

    try {
      if (paymentMethod === "cash") {
        const result = await cashOrder.mutateAsync(values);
        setPlacedOrder(result.order);
        toast.success("Order placed. Pay the courier when it arrives.");
        return;
      }

      const result = await sessionMutation.mutateAsync(values);
      writeCheckoutMarker(result.marker);
      setMarker(result.marker);

      setRedirecting(true);
      try {
        // The URL is used exactly once for navigation. It is never rendered,
        // stored, or logged.
        window.location.assign(result.url);
      } catch {
        setRedirecting(false);
        setUncertainSession(true);
        setReentryConfirmed(false);
        setProblem("session_unknown");
      }
    } catch (error) {
      if (isUnauthorized(error)) {
        onActionError(error);
        return;
      }

      const code = error instanceof ApiClientError ? error.code : undefined;
      const ambiguous =
        code === "network_error" ||
        code === "upstream_error" ||
        code === "internal_error" ||
        (error instanceof ApiClientError && error.status >= 500);

      if (code === "session_outcome_unknown" || (ambiguous && paymentMethod === "card")) {
        setUncertainSession(true);
        setReentryConfirmed(false);
        setProblem("session_unknown");
      } else if (code === "order_outcome_unknown" || ambiguous) {
        setProblem("order_unknown");
      } else if (code === "cart_changed" || code === "stock_changed") {
        setProblem("cart_changed");
        void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
      } else if (code === "checkout_in_progress") {
        setProblem("in_progress");
      } else {
        setFormError(
          error instanceof ApiClientError && error.message
            ? error.message
            : "Something went wrong. Please try again.",
        );
      }
    } finally {
      submittingRef.current = false;
    }
  }

  function submitForm(event: React.FormEvent<HTMLFormElement>) {
    void handleSubmit(placeOrder)(event);
  }

  if (cartQuery.isLoading) return <CheckoutSkeleton />;

  if (cartQuery.isError) {
    return (
      <ErrorState
        title="Checkout is taking a moment"
        description="We couldn't load your cart just now. Try again before placing an order."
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

  if (placedOrder) return <OrderPlaced order={placedOrder} />;

  if (products.length === 0) {
    return (
      <EmptyState
        icon={PackageCheck}
        title="Your cart is empty"
        description="Add a few essentials before checking out. Your cart summary will return here when it has items."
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
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <form
        onSubmit={submitForm}
        noValidate
        aria-busy={busy}
        className="space-y-6"
      >
        {reentryWarning ? (
          <div
            role="alert"
            className="rounded-3xl border border-terracotta/25 bg-terracotta/5 p-5"
          >
            <h2 className="flex items-center gap-2 font-heading text-lg font-semibold text-forest">
              <ShieldCheck aria-hidden className="size-5 text-terracotta" />
              A previous payment attempt was started
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-forest/75">
              This tab recorded an earlier card-checkout attempt. The store
              cannot tell us which Stripe session an order belongs to, so check
              your orders before creating another payment page. Creating another
              attempt may result in more than one payable page.
            </p>
            {!reentryConfirmed ? (
              <Button
                type="button"
                variant="outline"
                className="mt-4 h-10 rounded-full px-4"
                onClick={() => setReentryConfirmed(true)}
              >
                I have checked my orders — allow a new attempt
              </Button>
            ) : (
              <p className="mt-3 text-xs font-semibold text-terracotta">
                A new attempt is allowed. The earlier session may still exist.
              </p>
            )}
          </div>
        ) : null}

        <section
          aria-labelledby="delivery-heading"
          className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6"
        >
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-secondary text-forest">
              <MapPin aria-hidden className="size-5" />
            </span>
            <div>
              <h2
                id="delivery-heading"
                className="font-heading text-xl font-semibold text-forest"
              >
                Delivery address
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                The store requires street, city, and phone details for every
                order.
              </p>
            </div>
          </div>

          {addresses.length > 0 ? (
            <div className="mt-5 rounded-2xl border border-border/70 bg-secondary/30 p-4">
              <p className="text-xs font-semibold tracking-[0.16em] text-terracotta uppercase">
                Saved addresses
              </p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {addresses.map((address) => (
                  <li key={address._id}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => applyAddress(address)}
                      className="h-full w-full rounded-2xl border border-border/70 bg-background p-3 text-left transition-colors hover:border-primary/40 hover:bg-card focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30 disabled:opacity-60"
                    >
                      <span className="block truncate text-sm font-semibold text-forest">
                        {address.name || "Saved address"}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {address.details}, {address.city}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {address.phone}
                      </span>
                      <span className="mt-2 block text-[0.7rem] font-semibold text-terracotta">
                        Use this address
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">
                Choose a saved address to fill the form.{" "}
                <Link
                  href="/account#addresses"
                  prefetch={false}
                  className="font-semibold text-terracotta underline-offset-4 hover:underline"
                >
                  Manage saved addresses
                </Link>
                .
              </p>
            </div>
          ) : null}

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <FormField
              id="checkout-name"
              label="Full name"
              optional
              error={errors.name?.message}
              className="sm:col-span-2"
            >
              <Input
                id="checkout-name"
                autoComplete="name"
                placeholder="Name for the courier"
                className="h-11 rounded-xl px-3"
                aria-invalid={errors.name ? true : undefined}
                aria-describedby={errors.name ? "checkout-name-error" : undefined}
                disabled={busy}
                {...register("name")}
              />
            </FormField>

            <FormField
              id="checkout-details"
              label="Street address"
              error={errors.details?.message}
              className="sm:col-span-2"
            >
              <Input
                id="checkout-details"
                autoComplete="street-address"
                placeholder="Building, street, area"
                className="h-11 rounded-xl px-3"
                aria-invalid={errors.details ? true : undefined}
                aria-describedby={
                  errors.details ? "checkout-details-error" : undefined
                }
                disabled={busy}
                {...register("details")}
              />
            </FormField>

            <FormField id="checkout-city" label="City" error={errors.city?.message}>
              <Input
                id="checkout-city"
                autoComplete="address-level2"
                placeholder="Cairo"
                className="h-11 rounded-xl px-3"
                aria-invalid={errors.city ? true : undefined}
                aria-describedby={
                  errors.city ? "checkout-city-error" : undefined
                }
                disabled={busy}
                {...register("city")}
              />
            </FormField>

            <FormField
              id="checkout-phone"
              label="Phone"
              error={errors.phone?.message}
            >
              <Input
                id="checkout-phone"
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                placeholder="01012345678"
                className="h-11 rounded-xl px-3"
                aria-invalid={errors.phone ? true : undefined}
                aria-describedby={
                  errors.phone ? "checkout-phone-error" : undefined
                }
                disabled={busy}
                {...register("phone")}
              />
            </FormField>

            <FormField
              id="checkout-postal"
              label="Postal code"
              optional
              error={errors.postalCode?.message}
              className="sm:col-span-2"
            >
              <Input
                id="checkout-postal"
                autoComplete="postal-code"
                inputMode="numeric"
                placeholder="Optional"
                className="h-11 rounded-xl px-3"
                aria-invalid={errors.postalCode ? true : undefined}
                aria-describedby={
                  errors.postalCode ? "checkout-postal-error" : undefined
                }
                disabled={busy}
                {...register("postalCode")}
              />
            </FormField>
          </div>
        </section>

        <section
          aria-labelledby="payment-heading"
          className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6"
        >
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-secondary text-forest">
              <Wallet aria-hidden className="size-5" />
            </span>
            <div>
              <h2
                id="payment-heading"
                className="font-heading text-xl font-semibold text-forest"
              >
                Payment method
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Cash on delivery is created immediately. Card payment opens the
                store&apos;s secure Stripe Checkout page.
              </p>
            </div>
          </div>

          <RadioGroup
            value={paymentMethod}
            onValueChange={(value) =>
              setPaymentMethod(value === "card" ? "card" : "cash")
            }
            className="mt-5 gap-3"
            disabled={busy}
            aria-label="Payment method"
          >
            <label
              htmlFor="payment-cash"
              className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors ${
                paymentMethod === "cash"
                  ? "border-primary/40 bg-primary/5"
                  : "border-border/70 bg-background"
              }`}
            >
              <RadioGroupItem
                value="cash"
                id="payment-cash"
                className="mt-0.5"
              />
              <span>
                <span className="flex items-center gap-2 text-sm font-semibold text-forest">
                  <Truck aria-hidden className="size-4" />
                  Cash on delivery
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                  Place the order now and pay the courier when it arrives.
                </span>
              </span>
            </label>

            <label
              htmlFor="payment-card"
              className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors ${
                paymentMethod === "card"
                  ? "border-primary/40 bg-primary/5"
                  : "border-border/70 bg-background"
              }`}
            >
              <RadioGroupItem
                value="card"
                id="payment-card"
                className="mt-0.5"
              />
              <span>
                <span className="flex items-center gap-2 text-sm font-semibold text-forest">
                  <CreditCard aria-hidden className="size-4" />
                  Card payment
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                  You will be redirected to Stripe. Returning to FreshCart does
                  not by itself confirm payment.
                </span>
              </span>
            </label>
          </RadioGroup>
        </section>

        {stockIssue ? (
          <div
            role="alert"
            className="rounded-2xl border border-terracotta/25 bg-terracotta/5 p-4 text-sm text-forest"
          >
            Some items are above current stock. Review your cart before placing
            this order.{" "}
            <Link
              href="/cart"
              prefetch={false}
              className="font-semibold text-terracotta underline-offset-4 hover:underline"
            >
              Update cart
            </Link>
          </div>
        ) : null}

        {problem ? (
          <CheckoutProblemPanel
            problem={problem}
            onRetryReview={() => setProblem(null)}
          />
        ) : null}

        {formError ? <FormAlert>{formError}</FormAlert> : null}

        <div className="space-y-2">
          <Button
            type="submit"
            disabled={busy || Boolean(stockIssue) || cardBlocked}
            className="h-12 w-full rounded-full px-6"
          >
            {busy ? (
              <>
                <Loader2 aria-hidden className="size-4 animate-spin" />
                {redirecting ? "Opening secure payment…" : "Placing order…"}
              </>
            ) : paymentMethod === "cash" ? (
              <>
                Place cash-on-delivery order
                <ArrowRight aria-hidden className="size-4" />
              </>
            ) : (
              <>
                Continue to secure payment
                <ArrowRight aria-hidden className="size-4" />
              </>
            )}
          </Button>
          <p className="text-center text-xs leading-relaxed text-muted-foreground">
            We never automatically retry order or payment creation. If a request
            is interrupted, check your orders before trying again.
          </p>
        </div>
      </form>

      <aside
        aria-labelledby="checkout-summary-heading"
        className="rounded-3xl border border-border/80 bg-card p-5 sm:p-6 lg:sticky lg:top-28"
      >
        <h2
          id="checkout-summary-heading"
          className="font-heading text-xl font-semibold text-forest"
        >
          Order summary
        </h2>

        <ul className="mt-4 space-y-3">
          {products.map((item) => (
            <li
              key={item._id ?? item.product._id}
              className="flex items-start justify-between gap-3 text-sm"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium text-forest">
                  {item.product.title}
                </span>
                <span className="text-xs text-muted-foreground">
                  Qty {item.count}
                </span>
              </span>
              <span className="shrink-0 font-medium text-forest">
                {formatPrice(cartLineTotal(item))}
              </span>
            </li>
          ))}
        </ul>

        <dl className="mt-5 space-y-3 border-t border-border/70 pt-4 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">
              Items ({units} {units === 1 ? "unit" : "units"})
            </dt>
            <dd className="font-medium text-forest">{formatPrice(subtotal)}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">Tax estimate</dt>
            <dd className="font-medium text-forest">
              {formatPrice(ESTIMATED_TAX)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">Shipping estimate</dt>
            <dd className="font-medium text-forest">
              {formatPrice(ESTIMATED_SHIPPING)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-border/70 pt-4">
            <dt className="font-semibold text-forest">Estimated total</dt>
            <dd className="font-heading text-2xl font-semibold text-forest">
              {formatPrice(estimatedTotal)}
            </dd>
          </div>
        </dl>

        <p className="mt-4 rounded-2xl bg-secondary/60 p-3 text-xs leading-relaxed text-muted-foreground">
          Tax ({formatPrice(ESTIMATED_TAX)}) and shipping (
          {formatPrice(ESTIMATED_SHIPPING)}) are clearly labelled estimates. The
          order confirmation returned by the store is authoritative.
        </p>

        <Button asChild variant="outline" className="mt-4 h-10 w-full rounded-full">
          <Link href="/cart" prefetch={false}>
            Back to cart
          </Link>
        </Button>
      </aside>
    </div>
  );
}

function CheckoutProblemPanel({
  problem,
  onRetryReview,
}: {
  problem: CheckoutProblem;
  onRetryReview: () => void;
}) {
  const copy: Record<
    CheckoutProblem,
    { title: string; description: string; retryLabel?: string }
  > = {
    session_unknown: {
      title: "Payment page creation could not be confirmed",
      description:
        "We could not confirm whether the secure payment page was created or what its payment status is. The request may still have reached the store. Check your orders before starting another attempt.",
      retryLabel: "Review the warning and start a new attempt",
    },
    order_unknown: {
      title: "Order creation could not be confirmed",
      description:
        "We could not confirm whether your order was created. Check your orders before trying again. Placing another order may create a duplicate.",
    },
    cart_changed: {
      title: "Your cart changed",
      description:
        "Your cart is empty, changed, or an item is no longer available in the requested quantity. Review your cart before trying again. If you already placed this order, it will be in your order history.",
    },
    in_progress: {
      title: "A checkout is already in progress",
      description:
        "Another checkout request for this account is still being processed in this server instance. Wait a moment and check your orders before trying again.",
    },
  };

  const content = copy[problem];

  return (
    <div
      role="alert"
      className="rounded-2xl border border-terracotta/25 bg-terracotta/5 p-4"
    >
      <h3 className="font-heading text-lg font-semibold text-forest">
        {content.title}
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-forest/75">
        {content.description}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button asChild variant="outline" className="h-10 rounded-full px-4">
          <Link href="/allorders" prefetch={false}>
            Check my orders
          </Link>
        </Button>
        <Button asChild variant="ghost" className="h-10 rounded-full px-4">
          <Link href="/cart" prefetch={false}>
            Review my cart
          </Link>
        </Button>
        {content.retryLabel ? (
          <Button
            type="button"
            variant="ghost"
            className="h-10 rounded-full px-4"
            onClick={onRetryReview}
          >
            {content.retryLabel}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
