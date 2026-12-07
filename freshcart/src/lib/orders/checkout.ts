/**
 * Pure checkout-correlation helpers. No server-only or browser-only imports, so
 * this module can be compiled and exercised by the Node test runner.
 *
 * The upstream order API has no Stripe session id. This module therefore derives
 * a conservative, high-confidence association from the verified session user,
 * the order's card/paid flags, the checkout start time, and a canonical cart
 * fingerprint. It never claims proof of a specific Stripe session.
 *
 * Confirmation deliberately computes its recent-paid candidate set from the
 * server clock and the complete session-scoped order list. The submitted marker
 * can only match a candidate; it can never shrink the candidate set or hide a
 * second paid order.
 */

export type CorrelationClock = "upstream" | "app";

export interface CheckoutAttempt {
  startedAt: string;
  clock: CorrelationClock;
  fingerprint: string;
  itemCount: number;
  subtotal: number;
  /** Server time at signing. Authoritative for marker freshness. */
  issuedAt: number;
}

export interface CheckoutMarker {
  version: 2;
  createdAt: number;
  sequence: number;
  attempts: CheckoutAttempt[];
  /** HMAC-SHA256 over the complete canonical envelope, including the user id. */
  signature: string;
}

export type UnsignedCheckoutMarker = Omit<CheckoutMarker, "signature">;

export const CHECKOUT_MARKER_VERSION = 2 as const;
export const CHECKOUT_MARKER_TTL_MS = 30 * 60 * 1000;
export const CHECKOUT_POLL_WINDOW_MS = 120 * 1000;
/** How long after the poll window a late-arriving paid order may still match. */
export const CHECKOUT_CONFIRMATION_GRACE_MS = 10 * 60 * 1000;
/** Client polling cap, measured with a monotonic clock rather than a marker timestamp. */
export const CHECKOUT_CONFIRMATION_POLL_MAX_MS =
  CHECKOUT_POLL_WINDOW_MS + 30 * 1000;
/** Tolerated difference between the upstream Date header and app request time. */
export const CHECKOUT_CLOCK_SKEW_MS = 5 * 60 * 1000;
export const CHECKOUT_MAX_ATTEMPTS = 5;
export const CHECKOUT_MAX_SEQUENCE = 1_000_000;
export const CHECKOUT_MAX_FINGERPRINT_LENGTH = 2048;
export const CHECKOUT_MAX_ITEM_COUNT = 10_000;
export const CHECKOUT_MAX_SUBTOTAL = 1_000_000_000;

/**
 * Server-controlled window used to enumerate recent paid card orders. It is
 * deliberately independent of the submitted attempt list and as wide as the
 * marker lifetime. A wider window can only add ambiguity, never hide an order.
 */
export const CHECKOUT_RECENT_PAID_WINDOW_MS = CHECKOUT_MARKER_TTL_MS;

/**
 * Per-attempt matching horizon. Kept separate from the candidate window so a
 * late unrelated purchase is not attributed to an old attempt.
 */
export const CHECKOUT_MATCH_HORIZON_MS =
  CHECKOUT_POLL_WINDOW_MS + CHECKOUT_CONFIRMATION_GRACE_MS;

const MARKER_KEYS = [
  "attempts",
  "createdAt",
  "sequence",
  "signature",
  "version",
] as const;

const ATTEMPT_KEYS = [
  "clock",
  "fingerprint",
  "issuedAt",
  "itemCount",
  "startedAt",
  "subtotal",
] as const;

export interface FingerprintLine {
  productId?: unknown;
  count?: unknown;
}

export interface CartSummaryLine extends FingerprintLine {
  price?: unknown;
}

export interface CartSummaryFingerprint {
  fingerprint: string;
  itemCount: number;
  subtotal: number;
}

export interface CheckoutOrderLike {
  _id?: unknown;
  paymentMethodType?: unknown;
  isPaid?: unknown;
  createdAt?: unknown;
  cartItems?: unknown;
}

export type CheckoutConfirmationState =
  | "none"
  | "confirmed"
  | "pending"
  | "ambiguous"
  | "unconfirmed";

export type CheckoutEvaluationReason =
  | "no_marker"
  | "marker_required"
  | "invalid_marker"
  | "invalid_signature"
  | "verification_unavailable"
  | "confirmed_match"
  | "multiple_paid_orders"
  | "awaiting_confirmation"
  | "unpaid_match"
  | "no_paid_order"
  | "fingerprint_mismatch"
  | "earlier_attempt_matched"
  | "order_before_attempt"
  | "untrusted_clock"
  | "missing_order_id"
  | "unreadable_order_time";

export interface CheckoutEvaluation {
  state: CheckoutConfirmationState;
  reason: CheckoutEvaluationReason;
  matchedOrderId: string | null;
  candidates: CheckoutOrderLike[];
  allTrusted: boolean;
  latestAttempt: CheckoutAttempt | null;
  pollUntil: number | null;
}

const OBJECT_ID = /^[a-f0-9]{24}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function hasExactKeys(
  record: Record<string, unknown>,
  keys: readonly string[],
): boolean {
  const actual = Object.keys(record);
  if (actual.length !== keys.length) return false;
  return keys.every((key) =>
    Object.prototype.hasOwnProperty.call(record, key),
  );
}

function readCount(value: unknown): number | null {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value > 0
    ? value
    : null;
}

function readProductId(value: unknown): string | null {
  return typeof value === "string" && OBJECT_ID.test(value) ? value : null;
}

/**
 * Canonical cart identity: aggregate duplicate product lines, sort by product
 * id, and encode `id:count` pairs. Duplicate lines are summed so two equivalent
 * carts produce the same fingerprint.
 */
export function canonicalFingerprint(
  lines: readonly FingerprintLine[],
): string | null {
  if (!Array.isArray(lines) || lines.length === 0) return null;

  const totals = new Map<string, number>();

  for (const line of lines) {
    const productId = readProductId(line?.productId);
    const count = readCount(line?.count);
    if (!productId || count === null) return null;
    totals.set(productId, (totals.get(productId) ?? 0) + count);
  }

  return [...totals.entries()]
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([productId, count]) => `${productId}:${count}`)
    .join("|");
}

export function summarizeCartLines(
  lines: readonly CartSummaryLine[],
): CartSummaryFingerprint | null {
  const fingerprint = canonicalFingerprint(lines);
  if (!fingerprint) return null;

  let itemCount = 0;
  let subtotal = 0;

  for (const line of lines) {
    const count = readCount(line?.count);
    const price = line?.price;
    if (count === null) return null;
    if (
      typeof price !== "number" ||
      !Number.isFinite(price) ||
      price < 0
    ) {
      return null;
    }

    itemCount += count;
    subtotal += count * price;
  }

  return { fingerprint, itemCount, subtotal };
}

export function orderFingerprint(order: CheckoutOrderLike): string | null {
  if (!isRecord(order) || !Array.isArray(order.cartItems)) return null;

  return canonicalFingerprint(
    order.cartItems.map((item) => {
      const record = isRecord(item) ? item : {};
      const product = isRecord(record.product) ? record.product : {};
      return {
        productId: product._id ?? product.id,
        count: record.count,
      };
    }),
  );
}

export function isCheckoutAttempt(value: unknown): value is CheckoutAttempt {
  if (!isRecord(value) || !hasExactKeys(value, ATTEMPT_KEYS)) return false;
  if (value.clock !== "upstream" && value.clock !== "app") return false;
  if (
    typeof value.fingerprint !== "string" ||
    value.fingerprint.length === 0 ||
    value.fingerprint.length > CHECKOUT_MAX_FINGERPRINT_LENGTH
  ) {
    return false;
  }
  if (
    typeof value.itemCount !== "number" ||
    !Number.isInteger(value.itemCount) ||
    value.itemCount <= 0 ||
    value.itemCount > CHECKOUT_MAX_ITEM_COUNT
  ) {
    return false;
  }
  if (
    typeof value.subtotal !== "number" ||
    !Number.isFinite(value.subtotal) ||
    value.subtotal < 0 ||
    value.subtotal > CHECKOUT_MAX_SUBTOTAL
  ) {
    return false;
  }
  if (
    typeof value.issuedAt !== "number" ||
    !Number.isInteger(value.issuedAt) ||
    value.issuedAt <= 0
  ) {
    return false;
  }
  if (
    typeof value.startedAt !== "string" ||
    value.startedAt.length === 0 ||
    value.startedAt.length > 64
  ) {
    return false;
  }
  return Number.isFinite(Date.parse(value.startedAt));
}

export function isCheckoutMarker(value: unknown): value is CheckoutMarker {
  if (!isRecord(value) || !hasExactKeys(value, MARKER_KEYS)) return false;
  if (value.version !== CHECKOUT_MARKER_VERSION) return false;
  if (
    typeof value.createdAt !== "number" ||
    !Number.isInteger(value.createdAt) ||
    value.createdAt <= 0
  ) {
    return false;
  }
  if (
    typeof value.sequence !== "number" ||
    !Number.isInteger(value.sequence) ||
    value.sequence <= 0 ||
    value.sequence > CHECKOUT_MAX_SEQUENCE
  ) {
    return false;
  }
  if (
    !Array.isArray(value.attempts) ||
    value.attempts.length === 0 ||
    value.attempts.length > CHECKOUT_MAX_ATTEMPTS
  ) {
    return false;
  }
  if (
    typeof value.signature !== "string" ||
    !/^[a-f0-9]{64}$/i.test(value.signature)
  ) {
    return false;
  }
  return value.attempts.every(isCheckoutAttempt);
}

export function isMarkerFresh(
  marker: CheckoutMarker,
  now: number,
): boolean {
  if (!isCheckoutMarker(marker)) return false;
  // Reject markers dated in the future; a future `createdAt` would otherwise
  // never expire because the age would be negative.
  if (marker.createdAt > now + CHECKOUT_CLOCK_SKEW_MS) return false;
  return now - marker.createdAt <= CHECKOUT_MARKER_TTL_MS;
}

export function createCheckoutMarker(now: number): UnsignedCheckoutMarker {
  return {
    version: CHECKOUT_MARKER_VERSION,
    createdAt: now,
    sequence: 0,
    attempts: [],
  };
}

/**
 * Adds an attempt while keeping at most five entries. The earliest attempt is
 * preserved because it is useful for earlier-attempt diagnostics; the most
 * recent attempts are kept for re-entry. The returned envelope is unsigned;
 * only the server-side issuer may sign it.
 *
 * `existing` must already have been verified by the caller. This function only
 * checks structure and freshness, never a signature.
 */
export function appendCheckoutAttempt(
  existing: CheckoutMarker | null,
  attempt: CheckoutAttempt,
  now: number = Date.now(),
): UnsignedCheckoutMarker {
  if (!isCheckoutAttempt(attempt)) {
    throw new Error("Invalid checkout attempt.");
  }

  const base =
    existing &&
    isCheckoutMarker(existing) &&
    isMarkerFresh(existing, now) &&
    existing.sequence < CHECKOUT_MAX_SEQUENCE
      ? existing
      : createCheckoutMarker(now);

  const attempts = [...base.attempts, attempt];
  const trimmed =
    attempts.length > CHECKOUT_MAX_ATTEMPTS
      ? [attempts[0], ...attempts.slice(-(CHECKOUT_MAX_ATTEMPTS - 1))]
      : attempts;

  return {
    version: CHECKOUT_MARKER_VERSION,
    createdAt: base.createdAt,
    sequence: base.sequence + 1,
    attempts: trimmed,
  };
}

export function correlationStart(
  rawDate: string | null | undefined,
  requestStartedAt: number,
): { startedAt: string; clock: CorrelationClock } {
  if (typeof rawDate === "string" && rawDate) {
    const parsed = Date.parse(rawDate);
    // Accept the upstream clock only when it is close to the app request time.
    // A missing, unparseable, or badly skewed header falls back to the app
    // clock, which can never produce `confirmed`.
    if (
      Number.isFinite(parsed) &&
      Math.abs(parsed - requestStartedAt) <= CHECKOUT_CLOCK_SKEW_MS
    ) {
      return { startedAt: new Date(parsed).toISOString(), clock: "upstream" };
    }
  }

  return { startedAt: new Date(requestStartedAt).toISOString(), clock: "app" };
}

export function isAllowedStripeUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0) return false;

  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      (url.hostname === "stripe.com" || url.hostname.endsWith(".stripe.com"))
    );
  } catch {
    return false;
  }
}

export function isExpectedReturnUrl(
  value: unknown,
  expectedOrigin: string,
  expectedPath: string,
): boolean {
  if (typeof value !== "string" || value.length === 0) return false;

  try {
    const url = new URL(value);
    const origin = new URL(expectedOrigin);
    return (
      url.protocol === origin.protocol &&
      url.host.toLowerCase() === origin.host.toLowerCase() &&
      url.pathname === expectedPath &&
      !url.search &&
      !url.hash
    );
  } catch {
    return false;
  }
}

function parseStart(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function isPaidCardOrder(order: CheckoutOrderLike): boolean {
  return (
    isRecord(order) &&
    order.paymentMethodType === "card" &&
    order.isPaid === true
  );
}

function isUnpaidCardOrder(order: CheckoutOrderLike): boolean {
  return (
    isRecord(order) &&
    order.paymentMethodType === "card" &&
    order.isPaid !== true
  );
}

function orderId(order: CheckoutOrderLike): string | null {
  return typeof order?._id === "string" ? order._id : null;
}

interface RecentPaidGuard {
  paid: CheckoutOrderLike[];
  unreadable: CheckoutOrderLike[];
}

/**
 * Enumerates recent paid card orders from the server clock, not from the
 * submitted marker. Paid orders with a missing, malformed, or future timestamp
 * are returned as unreadable instead of being silently ignored.
 */
export function recentPaidGuard(
  orders: readonly CheckoutOrderLike[],
  now: number,
): RecentPaidGuard {
  const windowStart =
    now - CHECKOUT_RECENT_PAID_WINDOW_MS - CHECKOUT_CLOCK_SKEW_MS;
  const windowEnd = now + CHECKOUT_CLOCK_SKEW_MS;

  const paid: CheckoutOrderLike[] = [];
  const unreadable: CheckoutOrderLike[] = [];

  for (const order of orders) {
    if (!isPaidCardOrder(order)) continue;

    const createdAt = parseStart(order.createdAt);

    if (createdAt === null || createdAt > windowEnd) {
      unreadable.push(order);
      continue;
    }

    if (createdAt < windowStart) continue;
    paid.push(order);
  }

  return { paid, unreadable };
}

function emptyEvaluation(
  reason: CheckoutEvaluationReason = "no_marker",
): CheckoutEvaluation {
  return {
    state: reason === "no_marker" ? "none" : "unconfirmed",
    reason,
    matchedOrderId: null,
    candidates: [],
    allTrusted: false,
    latestAttempt: null,
    pollUntil: null,
  };
}

function latestAttemptOf(
  marker: CheckoutMarker | null,
): CheckoutAttempt | null {
  if (!marker || !isCheckoutMarker(marker)) return null;
  return marker.attempts[marker.attempts.length - 1] ?? null;
}

export function evaluateCheckout(
  marker: CheckoutMarker | null,
  orders: readonly CheckoutOrderLike[],
  now: number,
): CheckoutEvaluation {
  const guard = recentPaidGuard(orders, now);
  const latestAttempt = latestAttemptOf(marker);

  // The independent paid-order guard runs before marker validity is considered.
  // A known multiple-paid-order condition takes precedence over an unreadable
  // timestamp: never overlook two readable paid orders because a third order
  // happens to have an unreadable time. When fewer than two readable paid orders
  // exist, an unreadable paid order still fails closed as unconfirmed.
  if (guard.paid.length >= 2) {
    return {
      ...emptyEvaluation("multiple_paid_orders"),
      state: "ambiguous",
      candidates: guard.paid,
      latestAttempt,
    };
  }

  if (guard.unreadable.length > 0) {
    return {
      ...emptyEvaluation("unreadable_order_time"),
      candidates: [...guard.paid, ...guard.unreadable],
      latestAttempt,
    };
  }

  if (!marker) {
    if (guard.paid.length === 1) {
      return {
        ...emptyEvaluation("marker_required"),
        candidates: guard.paid,
      };
    }
    return emptyEvaluation("no_marker");
  }

  if (!isCheckoutMarker(marker)) {
    return {
      ...emptyEvaluation("invalid_marker"),
      candidates: guard.paid,
      latestAttempt,
    };
  }

  const attempts = marker.attempts;
  const starts = attempts.map((attempt) => parseStart(attempt.startedAt));
  if (starts.some((value) => value === null)) {
    return {
      ...emptyEvaluation("invalid_marker"),
      candidates: guard.paid,
      latestAttempt,
    };
  }

  const latest = attempts[attempts.length - 1];
  const latestStart = starts[starts.length - 1] as number;
  const matchStart = latestStart - CHECKOUT_CLOCK_SKEW_MS;
  const matchEnd = latestStart + CHECKOUT_MATCH_HORIZON_MS;
  const pollUntil = latestStart + CHECKOUT_POLL_WINDOW_MS;
  const allTrusted = attempts.every((attempt) => attempt.clock === "upstream");

  if (guard.paid.length === 0) {
    const unpaidMatch = orders.some((order) => {
      if (!isUnpaidCardOrder(order)) return false;
      const createdAt = parseStart(order.createdAt);
      return (
        createdAt !== null &&
        createdAt >= matchStart &&
        createdAt <= matchEnd &&
        createdAt <= now + CHECKOUT_CLOCK_SKEW_MS &&
        orderFingerprint(order) === latest.fingerprint
      );
    });

    if (now <= pollUntil) {
      return {
        ...emptyEvaluation(
          unpaidMatch ? "unpaid_match" : "awaiting_confirmation",
        ),
        state: "pending",
        allTrusted,
        latestAttempt: latest,
        pollUntil,
      };
    }

    return {
      ...emptyEvaluation("no_paid_order"),
      allTrusted,
      latestAttempt: latest,
      pollUntil,
    };
  }

  const order = guard.paid[0];
  const orderStart = parseStart(order.createdAt) as number;
  const fingerprintMatches =
    orderFingerprint(order) === latest.fingerprint;
  const inLatestWindow =
    orderStart >= matchStart && orderStart <= matchEnd;

  if (allTrusted && fingerprintMatches && inLatestWindow) {
    const matchedId = orderId(order);

    if (!matchedId) {
      return {
        ...emptyEvaluation("missing_order_id"),
        candidates: guard.paid,
        allTrusted,
        latestAttempt: latest,
        pollUntil,
      };
    }

    return {
      ...emptyEvaluation("confirmed_match"),
      state: "confirmed",
      matchedOrderId: matchedId,
      candidates: [order],
      allTrusted,
      latestAttempt: latest,
      pollUntil,
    };
  }

  const earlierMatch = attempts.slice(0, -1).some((attempt) => {
    const start = parseStart(attempt.startedAt);
    return (
      start !== null &&
      orderStart >= start - CHECKOUT_CLOCK_SKEW_MS &&
      orderStart <= start + CHECKOUT_MATCH_HORIZON_MS &&
      orderFingerprint(order) === attempt.fingerprint
    );
  });

  if (allTrusted && earlierMatch) {
    return {
      ...emptyEvaluation("earlier_attempt_matched"),
      candidates: guard.paid,
      allTrusted,
      latestAttempt: latest,
      pollUntil,
    };
  }

  if (fingerprintMatches && orderStart < matchStart) {
    return {
      ...emptyEvaluation("order_before_attempt"),
      candidates: guard.paid,
      allTrusted,
      latestAttempt: latest,
      pollUntil,
    };
  }

  return {
    ...emptyEvaluation(
      allTrusted ? "fingerprint_mismatch" : "untrusted_clock",
    ),
    candidates: guard.paid,
    allTrusted,
    latestAttempt: latest,
    pollUntil,
  };
}
