"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  CircleAlert,
  Clock3,
  Loader2,
  PackageOpen,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { OrderPricingSummary } from "@/components/orders/order-pricing-summary";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPrice } from "@/lib/format";
import {
  CHECKOUT_CONFIRMATION_POLL_MAX_MS,
  type CheckoutEvaluationReason,
  type CheckoutMarker,
} from "@/lib/orders/checkout";
import { readCheckoutMarker } from "@/lib/orders/checkout-marker";
import {
  dismissPaymentStatus,
  paymentStatusPanelMode,
  type DismissibleMarkerState,
} from "@/lib/orders/confirmation-ui";
import {
  buildOrderPricing,
  deliveryStatusLabel,
  formatOrderDate,
  isOrderId,
  paymentMethodLabel,
  paymentStatusLabel,
} from "@/lib/orders/presentation";
import { useSessionExpiryRedirect } from "@/lib/query/action-errors";
import {
  useCheckoutConfirmation,
  useOrders,
} from "@/lib/query/orders";
import type {
  CheckoutConfirmationEvaluation,
  Order,
} from "@/types/api";

function paymentStatusVariant(
  order: Order,
): "default" | "secondary" | "outline" {
  if (order.paymentMethodType === "cash") return "secondary";
  if (order.paymentMethodType === "card" && order.isPaid === true) {
    return "default";
  }
  return "outline";
}

function OrderRow({
  order,
  highlighted = false,
}: {
  order: Order;
  highlighted?: boolean;
}) {
  const pricing = buildOrderPricing(order);
  const method = paymentMethodLabel(order);
  const status = paymentStatusLabel(order);
  const delivery = deliveryStatusLabel(order);
  const shipping = order.shippingAddress;
  const detailsHref = isOrderId(order._id)
    ? `/allorders/${order._id}`
    : null;
  const remainingLineCount = Math.max(pricing.lines.length - 2, 0);

  return (
    <li
      className={`rounded-3xl border p-4 sm:p-5 ${
        highlighted
          ? "border-primary/40 bg-primary/5"
          : "border-border/70 bg-card"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.7rem] font-semibold tracking-[0.2em] text-terracotta uppercase">
            Order reference
          </p>
          <p className="mt-1 break-all font-mono text-xs font-semibold text-forest">
            {order._id}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant="outline">{method}</Badge>
          <Badge variant={paymentStatusVariant(order)}>{status}</Badge>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Placed</dt>
          <dd className="mt-0.5 font-medium text-forest">
            {formatOrderDate(order.createdAt)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Items</dt>
          <dd className="mt-0.5 font-medium text-forest">
            {pricing.itemCount}{" "}
            {pricing.itemCount === 1 ? "unit" : "units"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Delivery</dt>
          <dd className="mt-0.5 font-medium text-forest">{delivery}</dd>
        </div>
      </dl>

      {pricing.lines.length > 0 ? (
        <div className="mt-4 rounded-2xl border border-border/60 bg-secondary/20 px-3 py-2.5">
          <p className="text-[0.65rem] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
            Items
          </p>
          <ul className="mt-1.5 space-y-1">
            {pricing.lines.slice(0, 2).map((line) => (
              <li
                key={line.key}
                className="flex items-baseline justify-between gap-3 text-sm"
              >
                <span className="min-w-0 truncate text-forest">
                  {line.title}
                  <span className="text-muted-foreground">
                    {" "}
                    × {line.quantity > 0 ? line.quantity : "—"}
                  </span>
                </span>
                <span className="shrink-0 text-forest">
                  {line.lineTotal !== null
                    ? formatPrice(line.lineTotal)
                    : "—"}
                </span>
              </li>
            ))}
          </ul>
          {remainingLineCount > 0 ? (
            <p className="mt-1.5 text-xs text-muted-foreground">
              And {remainingLineCount} more line
              {remainingLineCount === 1 ? "" : "s"}.
            </p>
          ) : null}
        </div>
      ) : null}

      <OrderPricingSummary pricing={pricing} compact className="mt-4" />

      {shipping ? (
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          Ship to {shipping.details}, {shipping.city}
          {shipping.phone ? ` · ${shipping.phone}` : ""}
        </p>
      ) : (
        <p className="mt-3 text-xs font-medium text-terracotta">
          No shipping address is on file for this order. Contact support if this
          looks wrong.
        </p>
      )}

      {detailsHref ? (
        <Button
          asChild
          variant="outline"
          className="mt-4 h-10 rounded-full px-4"
        >
          <Link href={detailsHref} prefetch={false}>
            View order details
          </Link>
        </Button>
      ) : null}
    </li>
  );
}

function OrdersSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-24 rounded-3xl" />
      <Skeleton className="h-32 rounded-3xl" />
      <Skeleton className="h-32 rounded-3xl" />
    </div>
  );
}

function ConfirmationPanel({
  evaluation,
  matchedOrder,
  candidates,
  checking,
  onCheckAgain,
  onDismiss,
}: {
  evaluation: CheckoutConfirmationEvaluation;
  matchedOrder: Order | null;
  candidates: Order[];
  checking: boolean;
  onCheckAgain: () => void;
  onDismiss: () => void;
}) {
  if (evaluation.state === "none") return null;

  const checkAgain = (
    <Button
      type="button"
      variant="outline"
      className="h-10 rounded-full px-4"
      disabled={checking}
      onClick={onCheckAgain}
    >
      {checking ? (
        <Loader2 aria-hidden className="size-4 animate-spin" />
      ) : (
        <RefreshCw aria-hidden className="size-4" />
      )}
      {checking ? "Checking…" : "Check again"}
    </Button>
  );

  const dismiss = (
    <Button
      type="button"
      variant="ghost"
      className="h-10 rounded-full px-4"
      onClick={onDismiss}
    >
      Dismiss payment check
    </Button>
  );

  if (evaluation.state === "confirmed") {
    return (
      <section
        aria-labelledby="payment-confirmed-heading"
        className="rounded-3xl border border-primary/20 bg-primary/5 p-5 sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground">
            <CheckCircle2 aria-hidden className="size-5" />
          </span>
          <div>
            <h2
              id="payment-confirmed-heading"
              className="font-heading text-xl font-semibold text-forest"
            >
              Payment confirmed by the store
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-forest/75">
              A unique paid order matching this checkout was found. This is a
              high-confidence match based on your cart and checkout time, not
              proof of Stripe-session identity.
            </p>
          </div>
        </div>

        {matchedOrder ? (
          <ul className="mt-5">
            <OrderRow order={matchedOrder} highlighted />
          </ul>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          {checkAgain}
          {dismiss}
        </div>
      </section>
    );
  }

  if (evaluation.state === "ambiguous") {
    return (
      <section
        aria-labelledby="payment-ambiguous-heading"
        className="rounded-3xl border border-terracotta/25 bg-terracotta/5 p-5 sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-terracotta/10 text-terracotta">
            <CircleAlert aria-hidden className="size-5" />
          </span>
          <div>
            <h2
              id="payment-ambiguous-heading"
              className="font-heading text-xl font-semibold text-forest"
            >
              More than one recent paid order
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-forest/75">
              We found more than one recent paid card order. We can&apos;t
              safely tell which belongs to this checkout, so none is marked as
              confirmed. Review the candidates below and contact support if you
              believe you were charged twice.
            </p>
          </div>
        </div>

        <ul className="mt-5 space-y-3">
          {candidates.map((order) => (
            <OrderRow key={order._id} order={order} />
          ))}
        </ul>

        <div className="mt-4 flex flex-wrap gap-2">
          {checkAgain}
          {dismiss}
        </div>
      </section>
    );
  }

  if (evaluation.state === "pending") {
    return (
      <section
        aria-labelledby="payment-pending-heading"
        aria-live="polite"
        className="rounded-3xl border border-border/80 bg-secondary/40 p-5 sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-card text-forest">
            <Clock3 aria-hidden className="size-5" />
          </span>
          <div>
            <h2
              id="payment-pending-heading"
              className="flex items-center gap-2 font-heading text-xl font-semibold text-forest"
            >
              Waiting for the store to confirm your payment
              {checking ? (
                <Loader2 aria-hidden className="size-4 animate-spin" />
              ) : null}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-forest/75">
              This can take a moment. It is safe to close this page; the order
              will appear here when the store confirms it. We check again every
              few seconds for up to two minutes.
            </p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {checkAgain}
          {dismiss}
        </div>
      </section>
    );
  }

  const reasonCopy: Record<CheckoutEvaluationReason, string> = {
    no_marker: "",
    marker_required:
      "We found a recent paid card order, but the saved checkout details needed to verify it are missing. This is not a payment failure. Review the order below or contact support.",
    invalid_marker:
      "The saved checkout details were unreadable or out of date, so we can't confirm this payment.",
    invalid_signature:
      "The saved checkout details could not be verified, so we can't confirm this payment. This does not mean you were not charged. Review the orders below or contact support.",
    verification_unavailable:
      "Payment confirmation is temporarily unavailable. This does not mean your payment failed. Review the orders below or contact support.",
    confirmed_match: "",
    multiple_paid_orders: "",
    awaiting_confirmation: "",
    unpaid_match: "",
    no_paid_order:
      "No paid card order has appeared for this checkout yet. If you completed a payment, check again or contact support.",
    fingerprint_mismatch:
      "A paid order was found, but it could not be matched to this checkout. Review the orders below.",
    earlier_attempt_matched:
      "An earlier payment attempt appears to have completed. Review the orders below.",
    order_before_attempt:
      "A paid order was found, but it was created before this checkout attempt, so we can't confirm it as this payment. Review the orders below.",
    untrusted_clock:
      "The store did not provide a reliable checkout clock, so we can't safely confirm this payment. Review the orders below.",
    missing_order_id:
      "A paid order was found, but its reference was unreadable, so we can't safely confirm it. Review the orders below.",
    unreadable_order_time:
      "A paid card order has an unreadable timestamp, so we can't safely confirm this payment. Review the orders below.",
  };

  return (
    <section
      aria-labelledby="payment-unconfirmed-heading"
      className="rounded-3xl border border-terracotta/25 bg-terracotta/5 p-5 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-terracotta/10 text-terracotta">
          <CircleAlert aria-hidden className="size-5" />
        </span>
        <div>
          <h2
            id="payment-unconfirmed-heading"
            className="font-heading text-xl font-semibold text-forest"
          >
            We couldn&apos;t confirm this payment
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-forest/75">
            {reasonCopy[evaluation.reason] ||
              "The payment could not be confirmed from the store's order data."}
          </p>
        </div>
      </div>

      {candidates.length > 0 ? (
        <ul className="mt-5 space-y-3">
          {candidates.map((order) => (
            <OrderRow key={order._id} order={order} />
          ))}
        </ul>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        {checkAgain}
        {dismiss}
      </div>
    </section>
  );
}

function ConfirmationErrorPanel({
  checking,
  onRetry,
  onDismiss,
}: {
  checking: boolean;
  onRetry: () => void;
  onDismiss: () => void;
}) {
  return (
    <section
      aria-labelledby="payment-check-failed-heading"
      aria-live="polite"
      className="rounded-3xl border border-border/80 bg-secondary/40 p-5 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-card text-forest">
          <CircleAlert aria-hidden className="size-5" />
        </span>
        <div>
          <h2
            id="payment-check-failed-heading"
            className="font-heading text-xl font-semibold text-forest"
          >
            We couldn&apos;t check your payment status
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-forest/75">
            The store&apos;s order data could not be checked just now. This does
            not mean your payment failed. Your order history is still available
            below, or you can try again.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-10 rounded-full px-4"
          disabled={checking}
          onClick={onRetry}
        >
          {checking ? (
            <Loader2 aria-hidden className="size-4 animate-spin" />
          ) : (
            <RefreshCw aria-hidden className="size-4" />
          )}
          {checking ? "Checking…" : "Try again"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="h-10 rounded-full px-4"
          onClick={onDismiss}
        >
          Dismiss payment check
        </Button>
      </div>
    </section>
  );
}

export function OrdersView() {
  const ordersQuery = useOrders();
  useSessionExpiryRedirect(ordersQuery.error);

  const [paymentStatus, setPaymentStatus] = useState<
    DismissibleMarkerState<CheckoutMarker>
  >({ marker: null, dismissed: false });
  const [markerLoaded, setMarkerLoaded] = useState(false);
  const [pollElapsed, setPollElapsed] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const pollStartedAt = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPaymentStatus({
        marker: readCheckoutMarker(),
        dismissed: false,
      });
      pollStartedAt.current = performance.now();
      setMarkerLoaded(true);
    }, 0);

    return () => clearTimeout(timer);
  }, []);

  // The marker is only an input here. The BFF verifies its signature and
  // evaluates the order list; the browser never decides that a payment is
  // confirmed.
  const confirmationQuery = useCheckoutConfirmation(paymentStatus.marker);
  const evaluation = confirmationQuery.data?.evaluation ?? null;
  const matchedOrder = confirmationQuery.data?.matchedOrder ?? null;
  const candidates = confirmationQuery.data?.candidates ?? [];

  const orders = ordersQuery.data?.orders ?? [];
  const pending = evaluation?.state === "pending";
  // Polling is bounded by elapsed monotonic time, not by a timestamp supplied
  // in the marker or by the server's suggested window. A failed check is not
  // retried automatically; the user gets an explicit Try again action.
  const polling =
    pending &&
    !confirmationQuery.isError &&
    pollElapsed < CHECKOUT_CONFIRMATION_POLL_MAX_MS;
  const panelMode = paymentStatusPanelMode({
    markerLoaded,
    dismissed: paymentStatus.dismissed,
    hasEvaluation: evaluation !== null,
    isError: confirmationQuery.isError,
  });

  const refetchConfirmation = confirmationQuery.refetch;
  const refetchOrders = ordersQuery.refetch;

  useEffect(() => {
    if (!polling) return;

    const timer = setInterval(() => {
      const elapsed = performance.now() - pollStartedAt.current;
      setPollElapsed(elapsed);
      if (elapsed >= CHECKOUT_CONFIRMATION_POLL_MAX_MS) return;

      void refetchConfirmation();
      void refetchOrders();
    }, 3000);

    return () => clearInterval(timer);
  }, [polling, refetchConfirmation, refetchOrders]);

  function checkAgain() {
    pollStartedAt.current = performance.now();
    setPollElapsed(0);
    void refetchConfirmation();
    void refetchOrders();
  }

  function retryConfirmation() {
    void refetchConfirmation();
  }

  /**
   * Read-only refresh. It never creates an order, starts a checkout session, or
   * retries a payment; it only asks TanStack Query to re-read the same data.
   */
  function refreshOrders() {
    if (refreshing) return;

    setRefreshing(true);
    const requests: Promise<unknown>[] = [refetchOrders()];
    if (paymentStatus.marker) requests.push(refetchConfirmation());

    void Promise.allSettled(requests).finally(() => setRefreshing(false));
  }

  function dismiss() {
    // Presentation-only: the marker stays so the previous-attempt warning and
    // later confirmation checks continue to work after navigation or reload.
    setPaymentStatus((current) => dismissPaymentStatus(current));
  }

  if (ordersQuery.isLoading) return <OrdersSkeleton />;

  if (ordersQuery.isError) {
    return (
      <ErrorState
        title="Your orders are taking a moment"
        description="We couldn't load your order history just now. A read failure never means a payment succeeded. Try again."
        action={
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-full px-5"
            onClick={() => void ordersQuery.refetch()}
          >
            Try again
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-8">
      {panelMode === "evaluation" && evaluation ? (
        <ConfirmationPanel
          evaluation={evaluation}
          matchedOrder={matchedOrder}
          candidates={candidates}
          checking={
            confirmationQuery.isFetching || ordersQuery.isFetching
          }
          onCheckAgain={checkAgain}
          onDismiss={dismiss}
        />
      ) : null}

      {panelMode === "error" ? (
        <ConfirmationErrorPanel
          checking={confirmationQuery.isFetching}
          onRetry={retryConfirmation}
          onDismiss={dismiss}
        />
      ) : null}

      {markerLoaded && !paymentStatus.marker && !paymentStatus.dismissed &&
      panelMode !== "error" ? (
        <div className="flex items-start gap-3 rounded-3xl border border-border/70 bg-secondary/30 p-4 text-sm text-forest/75">
          <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
          <p>
            If you just completed a card payment, it may take a moment to
            appear. A Stripe redirect alone is never treated as confirmation.
          </p>
        </div>
      ) : null}

      <section aria-labelledby="order-history-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2
              id="order-history-heading"
              className="font-heading text-2xl font-semibold text-forest"
            >
              Order history
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Newest first. Each order links to its full item and payment
              details.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {orders.length > 0 ? (
              <p className="text-sm text-muted-foreground">
                {orders.length} {orders.length === 1 ? "order" : "orders"}
              </p>
            ) : null}
            <Button
              type="button"
              variant="outline"
              className="h-10 rounded-full px-4"
              disabled={refreshing}
              onClick={refreshOrders}
            >
              {refreshing ? (
                <Loader2 aria-hidden className="size-4 animate-spin" />
              ) : (
                <RefreshCw aria-hidden className="size-4" />
              )}
              {refreshing ? "Refreshing orders…" : "Refresh orders"}
            </Button>
          </div>
        </div>

        <span aria-live="polite" className="sr-only">
          {refreshing ? "Refreshing your orders." : ""}
        </span>

        {orders.length === 0 ? (
          <EmptyState
            icon={PackageOpen}
            title="No orders yet"
            description="When you place an order it will appear here with its payment and delivery status."
            action={
              <Button asChild className="h-11 rounded-full px-5">
                <Link href="/products" prefetch={false}>
                  Browse products
                </Link>
              </Button>
            }
          />
        ) : (
          <ul className="space-y-4">
            {orders.map((order) => (
              <OrderRow key={order._id} order={order} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
