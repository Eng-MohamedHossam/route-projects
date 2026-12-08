import "server-only";

import { getCartUpstream } from "@/lib/api/cart";
import { ApiError } from "@/lib/api/client";
import {
  createCashOrderUpstream,
  createCheckoutSessionUpstream,
  getOrdersUpstream,
} from "@/lib/api/orders";
import { env } from "@/lib/config/env";
import type { ShippingAddressInput } from "@/lib/validation/checkout";
import type {
  CartItem,
  CheckoutConfirmationBffResponse,
  CheckoutConfirmationEvaluation,
  CheckoutMarkerStatus,
  CheckoutSessionBffResponse,
  Order,
} from "@/types/api";
import { isOrderOwnedBy } from "./access";
import {
  correlationStart,
  evaluateCheckout,
  isAllowedStripeUrl,
  isExpectedReturnUrl,
  summarizeCartLines,
  type CheckoutAttempt,
  type CheckoutEvaluationReason,
} from "./checkout";
import {
  issueCheckoutMarker,
  resolveCorrelationSecret,
  verifyCheckoutMarker,
} from "./correlation-signature";
import { classifyCheckoutFailure, type CheckoutFlow } from "./failures";

const CART_CHANGED_MESSAGE =
  "Your cart changed or this order may already have been placed. Check your orders before trying again.";
const STOCK_CHANGED_MESSAGE =
  "Some items in your cart are no longer available in the requested quantity. Review your cart before trying again.";
const SESSION_UNKNOWN_MESSAGE =
  "We couldn't confirm whether the secure payment page was created. Its payment status is unknown. Check your orders before trying again.";
const ORDER_UNKNOWN_MESSAGE =
  "We couldn't confirm whether your order was created. Check your orders before trying again.";

export interface CheckoutCart {
  cartId: string;
  fingerprint: string;
  itemCount: number;
  subtotal: number;
  lines: CartItem[];
}

/**
 * Resolves the dedicated correlation secret. In production a missing or short
 * secret fails closed: card checkout is unavailable and confirmation can never
 * be returned. No secret material is logged.
 */
export function requireCorrelationSecret(): string {
  const result = resolveCorrelationSecret(
    env.NODE_ENV,
    env.CHECKOUT_CORRELATION_SECRET,
  );

  if (!result.ok) {
    console.error(
      "[checkout] CHECKOUT_CORRELATION_SECRET is missing or too short; card checkout is disabled.",
    );
    throw new ApiError(
      503,
      "Card checkout is temporarily unavailable. Please try again later.",
      "checkout_unavailable",
    );
  }

  return result.secret;
}

/**
 * Answers whether a client-supplied marker was issued for the authenticated
 * session. The result only decides whether to show a previous-attempt warning;
 * it never authorizes a payment and never changes the marker. A missing secret
 * is reported separately so the browser can fail safe without exposing why.
 */
export function verifySessionCheckoutMarker(
  userId: string,
  marker: unknown,
  now: number = Date.now(),
): CheckoutMarkerStatus {
  if (marker === undefined) return "none";

  const secret = resolveCorrelationSecret(
    env.NODE_ENV,
    env.CHECKOUT_CORRELATION_SECRET,
  );

  if (!secret.ok) return "unavailable";

  const verification = verifyCheckoutMarker(
    marker,
    userId,
    secret.secret,
    now,
  );

  if (verification.ok) return "valid";
  return verification.reason === "verification_unavailable"
    ? "unavailable"
    : "invalid";
}

function cartChangedError(): ApiError {
  return new ApiError(409, CART_CHANGED_MESSAGE, "cart_changed");
}

function stockChangedError(): ApiError {
  return new ApiError(409, STOCK_CHANGED_MESSAGE, "stock_changed");
}

function outcomeUnknownError(flow: CheckoutFlow): ApiError {
  return flow === "session"
    ? new ApiError(502, SESSION_UNKNOWN_MESSAGE, "session_outcome_unknown")
    : new ApiError(502, ORDER_UNKNOWN_MESSAGE, "order_outcome_unknown");
}

/**
 * Maps a deterministic upstream failure to a safe known error, and everything
 * ambiguous (timeout, network, 5xx) to an explicit outcome-unknown code. This is
 * the single place that decides whether the app may claim an operation failed.
 */
export function toCheckoutError(flow: CheckoutFlow, error: unknown): unknown {
  if (!(error instanceof ApiError)) return error;

  switch (classifyCheckoutFailure(flow, error.status, error.code)) {
    case "unauthorized":
    case "known":
      return error;
    case "cart_changed":
      return cartChangedError();
    case "session_outcome_unknown":
      return outcomeUnknownError("session");
    case "order_outcome_unknown":
      return outcomeUnknownError("cash");
  }
}

/**
 * Reads the session user's cart and validates everything checkout depends on:
 * a real cart id, at least one line, valid counts/prices, and current stock.
 */
export async function loadCheckoutCart(
  token: string,
  signal?: AbortSignal,
): Promise<CheckoutCart> {
  const cart = await getCartUpstream(token, signal);
  const cartId = cart?.cartId;
  const lines = cart?.data?.products;

  if (
    typeof cartId !== "string" ||
    !/^[a-f0-9]{24}$/i.test(cartId) ||
    !Array.isArray(lines) ||
    lines.length === 0
  ) {
    throw cartChangedError();
  }

  const summary = summarizeCartLines(
    lines.map((line) => ({
      productId: line?.product?._id ?? line?.product?.id,
      count: line?.count,
      price: line?.price,
    })),
  );

  if (!summary) throw cartChangedError();

  for (const line of lines) {
    const available = line?.product?.quantity;
    const count = line?.count;

    if (
      typeof available !== "number" ||
      !Number.isInteger(available) ||
      available <= 0
    ) {
      throw stockChangedError();
    }

    if (
      typeof count !== "number" ||
      !Number.isInteger(count) ||
      count <= 0 ||
      count > available
    ) {
      throw stockChangedError();
    }
  }

  return {
    cartId,
    fingerprint: summary.fingerprint,
    itemCount: summary.itemCount,
    subtotal: summary.subtotal,
    lines,
  };
}

function isOrderShape(value: unknown): value is Order {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<Order>;
  return (
    typeof candidate._id === "string" &&
    Array.isArray(candidate.cartItems) &&
    typeof candidate.createdAt === "string"
  );
}

export async function placeCashOrder(
  token: string,
  userId: string,
  cartId: string,
  shippingAddress: ShippingAddressInput,
  signal?: AbortSignal,
): Promise<Order> {
  let response;

  try {
    response = await createCashOrderUpstream(
      token,
      cartId,
      shippingAddress,
      signal,
    );
  } catch (error) {
    throw toCheckoutError("cash", error);
  }

  try {
    const order = response?.data;
    if (
      !isOrderShape(order) ||
      order.paymentMethodType !== "cash" ||
      !isOrderOwnedBy(order, userId)
    ) {
      // The upstream may have created the order even though its response was
      // unreadable. Never report this as a clean failure.
      throw outcomeUnknownError("cash");
    }

    return order;
  } catch (error) {
    // Any unexpected post-upstream failure is an unknown outcome, not a clean
    // rejection. The route will retain its lock until expiry.
    if (error instanceof ApiError) throw error;
    throw outcomeUnknownError("cash");
  }
}

export interface StartCheckoutSessionInput {
  token: string;
  userId: string;
  checkoutCart: CheckoutCart;
  origin: string;
  shippingAddress: ShippingAddressInput;
  requestStartedAt: number;
  existingMarker: unknown;
  secret: string;
  signal?: AbortSignal;
}

export async function startCheckoutSession({
  token,
  userId,
  checkoutCart,
  origin,
  shippingAddress,
  requestStartedAt,
  existingMarker,
  secret,
  signal,
}: StartCheckoutSessionInput): Promise<CheckoutSessionBffResponse> {
  if (!secret) {
    throw new ApiError(
      503,
      "Card checkout is temporarily unavailable. Please try again later.",
      "checkout_unavailable",
    );
  }

  // Verify the existing envelope before the upstream call. An invalid marker is
  // discarded entirely; it is never merged into the new server-issued envelope.
  const baseVerification = verifyCheckoutMarker(
    existingMarker,
    userId,
    secret,
    requestStartedAt,
  );
  const existingBase = baseVerification.ok ? baseVerification.marker : null;

  let response;

  try {
    response = await createCheckoutSessionUpstream(
      token,
      checkoutCart.cartId,
      origin,
      shippingAddress,
      signal,
    );
  } catch (error) {
    throw toCheckoutError("session", error);
  }

  try {
    const session = response?.data?.session;
    if (
      !session ||
      !isAllowedStripeUrl(session.url) ||
      !isExpectedReturnUrl(session.success_url, origin, "/allorders") ||
      !isExpectedReturnUrl(session.cancel_url, origin, "/cart")
    ) {
      throw outcomeUnknownError("session");
    }

    const start = correlationStart(response.dateHeader, requestStartedAt);
    const issuedAt = Date.now();
    const attempt: CheckoutAttempt = {
      ...start,
      fingerprint: checkoutCart.fingerprint,
      itemCount: checkoutCart.itemCount,
      subtotal: checkoutCart.subtotal,
      issuedAt,
    };
    const marker = issueCheckoutMarker(
      existingBase,
      attempt,
      userId,
      secret,
      issuedAt,
    );

    // The session URL is returned only so the browser can perform the redirect.
    // It is never logged or persisted by the BFF.
    return { url: session.url, marker };
  } catch (error) {
    // The session may already exist even if post-processing failed. Report an
    // unknown outcome and let the route retain its lock.
    if (error instanceof ApiError) throw error;
    throw outcomeUnknownError("session");
  }
}

export async function getSessionOrders(
  token: string,
  userId: string,
): Promise<Order[]> {
  const orders = await getOrdersUpstream(token, userId);

  if (!Array.isArray(orders)) {
    throw new ApiError(
      502,
      "We couldn't load your orders right now. Please try again.",
      "upstream_error",
    );
  }

  // Defence in depth: the upstream endpoint has no observed authorization, so
  // only orders whose populated owner matches the verified session are exposed.
  return orders
    .filter((order) => isOrderOwnedBy(order, userId))
    .slice()
    .sort((left, right) => {
      const leftTime = Date.parse(left?.createdAt);
      const rightTime = Date.parse(right?.createdAt);

      if (Number.isFinite(leftTime) && Number.isFinite(rightTime)) {
        return rightTime - leftTime;
      }
      if (Number.isFinite(leftTime)) return -1;
      if (Number.isFinite(rightTime)) return 1;
      return 0;
    });
}

function unconfirmedEvaluation(
  reason: CheckoutEvaluationReason,
): CheckoutConfirmationEvaluation {
  return {
    state: "unconfirmed",
    reason,
    matchedOrderId: null,
    allTrusted: false,
    pollUntil: null,
    shouldPoll: false,
  };
}

function toConfirmationResponse(
  evaluation: ReturnType<typeof evaluateCheckout>,
  orders: Order[],
): CheckoutConfirmationBffResponse {
  const byId = new Map(orders.map((order) => [order._id, order] as const));
  const candidates = evaluation.candidates
    .map((candidate) =>
      typeof candidate._id === "string" ? byId.get(candidate._id) : undefined,
    )
    .filter((order): order is Order => Boolean(order));

  return {
    evaluation: {
      state: evaluation.state,
      reason: evaluation.reason,
      matchedOrderId: evaluation.matchedOrderId,
      allTrusted: evaluation.allTrusted,
      pollUntil: evaluation.pollUntil,
      shouldPoll: evaluation.state === "pending",
    },
    matchedOrder:
      evaluation.matchedOrderId !== null
        ? (byId.get(evaluation.matchedOrderId) ?? null)
        : null,
    candidates,
  };
}

/**
 * Server-side confirmation evaluation. The independent recent-paid guard runs
 * first, using the session-scoped order lookup, so a missing, tampered,
 * rolled-back, or unverifiable marker can never hide a second paid order. Only
 * after that guard does the marker get verified and used for correlation.
 *
 * The response contains only the resulting state plus the user's own safe order
 * objects. A missing secret fails closed to `verification_unavailable` when no
 * paid-order guard result takes precedence.
 */
export async function evaluateSessionCheckout(
  token: string,
  userId: string,
  rawMarker: unknown,
  now: number = Date.now(),
): Promise<CheckoutConfirmationBffResponse> {
  const orders = await getSessionOrders(token, userId);

  // This is the independent paid-order guard. It deliberately ignores the
  // marker and the signing secret.
  const guard = evaluateCheckout(null, orders, now);

  if (
    guard.state === "ambiguous" ||
    guard.reason === "unreadable_order_time"
  ) {
    return toConfirmationResponse(guard, orders);
  }

  const secretResult = resolveCorrelationSecret(
    env.NODE_ENV,
    env.CHECKOUT_CORRELATION_SECRET,
  );

  if (!secretResult.ok) {
    // A single recent paid order is still safer reported as unconfirmed and
    // unverified than as a verification outage. With no candidate, the system
    // is fail-closed.
    if (guard.reason === "marker_required") {
      return toConfirmationResponse(guard, orders);
    }

    return {
      evaluation: unconfirmedEvaluation("verification_unavailable"),
      matchedOrder: null,
      candidates: [],
    };
  }

  if (rawMarker === undefined || rawMarker === null) {
    return toConfirmationResponse(guard, orders);
  }

  const verification = verifyCheckoutMarker(
    rawMarker,
    userId,
    secretResult.secret,
    now,
  );

  if (!verification.ok) {
    return toConfirmationResponse(
      {
        ...guard,
        state: "unconfirmed",
        reason: verification.reason,
        matchedOrderId: null,
        candidates: guard.candidates,
        allTrusted: false,
        latestAttempt: null,
        pollUntil: null,
      },
      orders,
    );
  }

  const evaluation = evaluateCheckout(verification.marker, orders, now);

  return toConfirmationResponse(evaluation, orders);
}
