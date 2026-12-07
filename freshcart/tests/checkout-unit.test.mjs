import assert from "node:assert/strict";

import {
  appendCheckoutAttempt,
  canonicalFingerprint,
  correlationStart,
  createCheckoutMarker,
  evaluateCheckout,
  isAllowedStripeUrl,
  isCheckoutMarker,
  isExpectedReturnUrl,
  isMarkerFresh,
  orderFingerprint,
  recentPaidGuard,
  summarizeCartLines,
  CHECKOUT_CLOCK_SKEW_MS,
  CHECKOUT_CONFIRMATION_GRACE_MS,
  CHECKOUT_MARKER_TTL_MS,
  CHECKOUT_MATCH_HORIZON_MS,
  CHECKOUT_MAX_ATTEMPTS,
  CHECKOUT_POLL_WINDOW_MS,
  CHECKOUT_RECENT_PAID_WINDOW_MS,
} from "./.tmp/checkout.js";
import {
  canonicalCheckoutPayload,
  issueCheckoutMarker,
  resolveCorrelationSecret,
  signCheckoutMarker,
  verifyCheckoutMarker,
  verifyCheckoutMarkerSignature,
} from "./.tmp/correlation-signature.js";

console.log("\nCheckout correlation helpers");

const A = "aaaaaaaaaaaaaaaaaaaaaaaa";
const B = "bbbbbbbbbbbbbbbbbbbbbbbb";
const C = "cccccccccccccccccccccccc";

assert.equal(canonicalFingerprint([]), null);
assert.equal(canonicalFingerprint([{ productId: A, count: 1 }]), `${A}:1`);
assert.equal(
  canonicalFingerprint([
    { productId: B, count: 2 },
    { productId: A, count: 1 },
    { productId: B, count: 1 },
  ]),
  `${A}:1|${B}:3`,
  "duplicate lines aggregate and ids sort deterministically",
);
for (const bad of [
  [{ productId: "not-an-id", count: 1 }],
  [{ productId: A, count: 0 }],
  [{ productId: A, count: 1.5 }],
  [{ productId: A, count: "2" }],
  [null],
]) {
  assert.equal(
    canonicalFingerprint(bad),
    null,
    `invalid fingerprint input is rejected: ${JSON.stringify(bad)}`,
  );
}

assert.deepEqual(
  summarizeCartLines([
    { productId: A, count: 2, price: 149 },
    { productId: B, count: 1, price: 50 },
  ]),
  { fingerprint: `${A}:2|${B}:1`, itemCount: 3, subtotal: 348 },
);
assert.equal(
  summarizeCartLines([{ productId: A, count: 1, price: Number.NaN }]),
  null,
  "invalid prices cannot produce correlation metadata",
);

assert.equal(
  orderFingerprint({
    cartItems: [
      { count: 1, product: { _id: A } },
      { count: 2, product: { id: B } },
    ],
  }),
  `${A}:1|${B}:2`,
);
assert.equal(orderFingerprint({ cartItems: [] }), null);
assert.equal(orderFingerprint({ cartItems: [{ count: 1, product: null }] }), null);

const SECRET = "test-correlation-secret-that-is-long-enough-1234";
const NOW = Date.parse("2026-12-05T12:00:00.000Z");

function checkoutAttempt(overrides = {}) {
  return {
    startedAt: new Date(NOW - 60_000).toISOString(),
    clock: "upstream",
    fingerprint: `${A}:1`,
    itemCount: 1,
    subtotal: 149,
    issuedAt: NOW - 1_000,
    ...overrides,
  };
}

function signedMarker(
  attempts,
  {
    userId = "user-1",
    createdAt = NOW - 1_000,
    sequence = attempts.length,
    secret = SECRET,
  } = {},
) {
  const payload = { userId, createdAt, sequence, attempts };

  return {
    version: 2,
    createdAt,
    sequence,
    attempts,
    signature: signCheckoutMarker(secret, payload),
  };
}

const attempt = checkoutAttempt();
const marker = signedMarker([attempt]);

/* -------------------------------------------------------------------------- */
/* Envelope integrity                                                         */
/* -------------------------------------------------------------------------- */

assert.deepEqual(
  verifyCheckoutMarker(marker, "user-1", SECRET, NOW),
  { ok: true, marker },
  "a correctly signed v2 envelope verifies",
);

const secondAttempt = checkoutAttempt({
  fingerprint: `${B}:2`,
  issuedAt: NOW - 2_000,
  startedAt: new Date(NOW - 120_000).toISOString(),
});

for (const [label, candidate] of [
  [
    "editing an attempt field",
    (() => {
      const signed = signedMarker([attempt]);
      return {
        ...signed,
        attempts: [{ ...signed.attempts[0], fingerprint: `${B}:1` }],
      };
    })(),
  ],
  [
    "editing the clock source",
    (() => {
      const signed = signedMarker([attempt]);
      return {
        ...signed,
        attempts: [{ ...signed.attempts[0], clock: "app" }],
      };
    })(),
  ],
  [
    "reordering attempts",
    (() => {
      const ordered = signedMarker([attempt, secondAttempt]);
      return { ...ordered, attempts: [ordered.attempts[1], ordered.attempts[0]] };
    })(),
  ],
  [
    "removing an attempt",
    (() => {
      const ordered = signedMarker([attempt, secondAttempt]);
      return { ...ordered, attempts: [ordered.attempts[1]] };
    })(),
  ],
  [
    "duplicating an attempt",
    (() => {
      const ordered = signedMarker([attempt, secondAttempt]);
      return { ...ordered, attempts: [ordered.attempts[0], ordered.attempts[0]] };
    })(),
  ],
  [
    "truncating the envelope",
    (() => {
      const ordered = signedMarker([attempt, secondAttempt]);
      return { ...ordered, attempts: [ordered.attempts[0]], sequence: 1 };
    })(),
  ],
  [
    "changing sequence",
    { ...marker, sequence: 2 },
  ],
  [
    "changing createdAt",
    { ...marker, createdAt: NOW - 2_000 },
  ],
]) {
  assert.deepEqual(
    verifyCheckoutMarker(candidate, "user-1", SECRET, NOW),
    { ok: false, reason: "invalid_signature" },
    `${label} invalidates the envelope signature`,
  );
}

assert.deepEqual(
  verifyCheckoutMarker(marker, "user-2", SECRET, NOW),
  { ok: false, reason: "invalid_signature" },
  "a signature valid for one user does not verify for another",
);

assert.deepEqual(
  verifyCheckoutMarker(
    marker,
    "user-1",
    "different-secret-value-32-chars-long!",
    NOW,
  ),
  { ok: false, reason: "invalid_signature" },
  "a different server secret cannot verify the envelope",
);

assert.deepEqual(
  verifyCheckoutMarker(marker, "user-1", null, NOW),
  { ok: false, reason: "verification_unavailable" },
  "a missing secret fails closed",
);

assert.deepEqual(
  verifyCheckoutMarker(
    { ...marker, signature: "not-hex" },
    "user-1",
    SECRET,
    NOW,
  ),
  { ok: false, reason: "invalid_marker" },
  "a malformed signature is rejected before comparison",
);

assert.deepEqual(
  verifyCheckoutMarker(
    { ...marker, createdAt: NOW + CHECKOUT_CLOCK_SKEW_MS + 1 },
    "user-1",
    SECRET,
    NOW,
  ),
  { ok: false, reason: "invalid_marker" },
  "a future-dated marker is rejected",
);

assert.deepEqual(
  verifyCheckoutMarker(
    signedMarker([
      checkoutAttempt({ issuedAt: NOW + CHECKOUT_CLOCK_SKEW_MS + 1 }),
    ]),
    "user-1",
    SECRET,
    NOW,
  ),
  { ok: false, reason: "invalid_marker" },
  "a future-dated issuedAt is rejected",
);

assert.deepEqual(
  verifyCheckoutMarker(
    signedMarker([
      checkoutAttempt({ issuedAt: NOW - CHECKOUT_MARKER_TTL_MS - 1 }),
    ]),
    "user-1",
    SECRET,
    NOW,
  ),
  { ok: false, reason: "invalid_marker" },
  "a stale issuedAt is rejected",
);

assert.deepEqual(
  verifyCheckoutMarker(
    signedMarker([
      checkoutAttempt({
        startedAt: new Date(NOW + CHECKOUT_CLOCK_SKEW_MS + 1).toISOString(),
      }),
    ]),
    "user-1",
    SECRET,
    NOW,
  ),
  { ok: false, reason: "invalid_marker" },
  "a future-dated startedAt is rejected",
);

assert.deepEqual(
  verifyCheckoutMarker(
    { ...marker, extra: true },
    "user-1",
    SECRET,
    NOW,
  ),
  { ok: false, reason: "invalid_marker" },
  "unknown marker keys are rejected",
);

assert.deepEqual(
  verifyCheckoutMarker(
    {
      ...marker,
      attempts: Array.from({ length: CHECKOUT_MAX_ATTEMPTS + 1 }, (_, index) =>
        checkoutAttempt({
          fingerprint: `${A}:${index + 1}`,
          issuedAt: NOW - 1_000 - index,
        }),
      ),
    },
    "user-1",
    SECRET,
    NOW,
  ),
  { ok: false, reason: "invalid_marker" },
  "more than five attempts are rejected structurally",
);

assert.deepEqual(
  verifyCheckoutMarker(
    signedMarker([checkoutAttempt({ fingerprint: "x".repeat(2049) })]),
    "user-1",
    SECRET,
    NOW,
  ),
  { ok: false, reason: "invalid_marker" },
  "an overlong fingerprint is rejected structurally",
);

assert.deepEqual(
  verifyCheckoutMarker(
    signedMarker([checkoutAttempt({ subtotal: -1 })]),
    "user-1",
    SECRET,
    NOW,
  ),
  { ok: false, reason: "invalid_marker" },
  "a negative subtotal is rejected structurally",
);

assert.deepEqual(
  verifyCheckoutMarker(
    signedMarker([checkoutAttempt({ itemCount: 1.5 })]),
    "user-1",
    SECRET,
    NOW,
  ),
  { ok: false, reason: "invalid_marker" },
  "a non-integer item count is rejected structurally",
);

/* -------------------------------------------------------------------------- */
/* Append and signing                                                         */
/* -------------------------------------------------------------------------- */

assert.equal(
  canonicalCheckoutPayload({
    userId: "user-1",
    createdAt: marker.createdAt,
    sequence: marker.sequence,
    attempts: marker.attempts,
  }),
  canonicalCheckoutPayload({
    userId: "user-1",
    createdAt: marker.createdAt,
    sequence: marker.sequence,
    attempts: marker.attempts.map((value) => ({ ...value })),
  }),
  "the canonical envelope payload is deterministic",
);

assert.equal(
  verifyCheckoutMarkerSignature(
    SECRET,
    {
      userId: "user-1",
      createdAt: marker.createdAt,
      sequence: marker.sequence,
      attempts: marker.attempts,
    },
    marker.signature,
  ),
  true,
);
assert.equal(
  verifyCheckoutMarkerSignature(
    SECRET,
    {
      userId: "user-1",
      createdAt: marker.createdAt,
      sequence: marker.sequence,
      attempts: marker.attempts,
    },
    "0".repeat(64),
  ),
  false,
);

const fresh = createCheckoutMarker(NOW);
assert.equal(fresh.version, 2);
assert.equal(fresh.sequence, 0);
assert.equal(fresh.attempts.length, 0);
assert.equal(isCheckoutMarker(fresh), false, "an unsigned/empty envelope is not usable");

const issued = issueCheckoutMarker(null, attempt, "user-1", SECRET, NOW);
assert.equal(issued.version, 2);
assert.equal(issued.sequence, 1);
assert.equal(issued.attempts.length, 1);
assert.equal(issued.createdAt, NOW);
assert.equal(isCheckoutMarker(issued), true);
assert.equal(isMarkerFresh(issued, NOW + CHECKOUT_MARKER_TTL_MS), true);
assert.equal(isMarkerFresh(issued, NOW + CHECKOUT_MARKER_TTL_MS + 1), false);
assert.equal(verifyCheckoutMarker(issued, "user-1", SECRET, NOW).ok, true);

const appended = issueCheckoutMarker(
  issued,
  checkoutAttempt({ fingerprint: `${B}:1`, issuedAt: NOW - 500 }),
  "user-1",
  SECRET,
  NOW,
);
assert.equal(appended.sequence, 2);
assert.equal(appended.createdAt, issued.createdAt);
assert.equal(appended.attempts.length, 2);
assert.equal(appended.attempts[0].fingerprint, `${A}:1`);
assert.equal(appended.attempts[1].fingerprint, `${B}:1`);
assert.equal(verifyCheckoutMarker(appended, "user-1", SECRET, NOW).ok, true);

const tamperedBase = { ...issued, sequence: 9 };
const freshAfterTamper = issueCheckoutMarker(
  tamperedBase,
  checkoutAttempt({ fingerprint: `${C}:1`, issuedAt: NOW - 400 }),
  "user-1",
  SECRET,
  NOW,
);
assert.equal(
  freshAfterTamper.sequence,
  1,
  "a tampered existing envelope is discarded, not re-signed",
);
assert.equal(freshAfterTamper.attempts.length, 1);
assert.equal(freshAfterTamper.attempts[0].fingerprint, `${C}:1`);

const staleBase = issueCheckoutMarker(
  null,
  checkoutAttempt({ issuedAt: NOW - 1_000 }),
  "user-1",
  SECRET,
  NOW - CHECKOUT_MARKER_TTL_MS - 1,
);
const freshAfterStale = issueCheckoutMarker(
  staleBase,
  checkoutAttempt({ fingerprint: `${C}:1`, issuedAt: NOW }),
  "user-1",
  SECRET,
  NOW,
);
assert.equal(freshAfterStale.sequence, 1, "a stale envelope starts a new sequence");
assert.equal(freshAfterStale.attempts.length, 1);

let trimmed = issued;
for (let index = 0; index < CHECKOUT_MAX_ATTEMPTS; index += 1) {
  trimmed = issueCheckoutMarker(
    trimmed,
    checkoutAttempt({
      fingerprint: `${B}:${index + 1}`,
      issuedAt: NOW - 100 - index,
    }),
    "user-1",
    SECRET,
    NOW,
  );
}
assert.equal(trimmed.attempts.length, 5, "at most five attempts are kept");
assert.equal(
  trimmed.attempts[0].fingerprint,
  `${A}:1`,
  "the earliest attempt is preserved",
);
assert.equal(trimmed.sequence, 6);
assert.equal(verifyCheckoutMarker(trimmed, "user-1", SECRET, NOW).ok, true);

const pureAppend = appendCheckoutAttempt(issued, attempt, NOW);
assert.equal(pureAppend.sequence, 2);
assert.equal(pureAppend.createdAt, issued.createdAt);
assert.equal("signature" in pureAppend, false, "the pure append helper never signs");

/* -------------------------------------------------------------------------- */
/* Evaluation                                                                 */
/* -------------------------------------------------------------------------- */

function paidOrder(overrides = {}) {
  return {
    _id: "order-1",
    paymentMethodType: "card",
    isPaid: true,
    createdAt: new Date(NOW - 30_000).toISOString(),
    cartItems: [{ count: 1, product: { _id: A } }],
    ...overrides,
  };
}

function orderFor(cartId, createdAt, overrides = {}) {
  return paidOrder({
    createdAt: new Date(createdAt).toISOString(),
    cartItems: [{ count: 1, product: { _id: cartId } }],
    ...overrides,
  });
}

let result = evaluateCheckout(marker, [paidOrder()], NOW);
assert.equal(result.state, "confirmed");
assert.equal(result.reason, "confirmed_match");
assert.equal(result.matchedOrderId, "order-1");

result = evaluateCheckout(
  marker,
  [paidOrder(), paidOrder({ _id: "order-2" })],
  NOW,
);
assert.equal(result.state, "ambiguous", "two paid orders are never resolved by guessing");
assert.equal(result.reason, "multiple_paid_orders");
assert.equal(result.candidates.length, 2);

result = evaluateCheckout(null, [paidOrder(), paidOrder({ _id: "order-2" })], NOW);
assert.equal(result.state, "ambiguous", "no marker still detects two paid orders");
assert.equal(result.reason, "multiple_paid_orders");

result = evaluateCheckout(
  null,
  [
    paidOrder(),
    paidOrder({ _id: "order-2" }),
    paidOrder({ _id: "order-3", createdAt: undefined }),
  ],
  NOW,
);
assert.equal(
  result.state,
  "ambiguous",
  "two readable paid orders win over a third unreadable timestamp",
);
assert.equal(result.reason, "multiple_paid_orders");
assert.equal(
  result.candidates.length,
  2,
  "the known paid candidates are still returned",
);

result = evaluateCheckout(
  signedMarker([attempt]),
  [paidOrder(), paidOrder({ _id: "order-2" })],
  NOW,
);
assert.equal(
  result.state,
  "ambiguous",
  "a rolled-back one-attempt envelope cannot hide a second paid order",
);

result = evaluateCheckout(
  marker,
  [paidOrder({ cartItems: [{ count: 2, product: { _id: A } }] })],
  NOW,
);
assert.equal(result.state, "unconfirmed");
assert.equal(result.reason, "fingerprint_mismatch");

const earlierPaid = orderFor(
  A,
  NOW - 3 * 60_000,
  { _id: "order-paid-earlier" },
);
const twoAttempts = signedMarker([
  checkoutAttempt({
    fingerprint: `${A}:1`,
    startedAt: new Date(NOW - 5 * 60_000).toISOString(),
    issuedAt: NOW - 5 * 60_000,
  }),
  checkoutAttempt({
    fingerprint: `${B}:2`,
    startedAt: new Date(NOW - 2 * 60_000).toISOString(),
    issuedAt: NOW - 2 * 60_000,
  }),
]);
result = evaluateCheckout(twoAttempts, [earlierPaid], NOW);
assert.equal(result.state, "unconfirmed");
assert.equal(
  result.reason,
  "earlier_attempt_matched",
  "a paid earlier attempt is reported without confirming the latest attempt",
);

const priorSameCart = orderFor(A, NOW - 10 * 60_000);
const freshSameCart = signedMarker([
  checkoutAttempt({
    fingerprint: `${A}:1`,
    startedAt: new Date(NOW - 60_000).toISOString(),
    issuedAt: NOW - 60_000,
  }),
]);
result = evaluateCheckout(freshSameCart, [priorSameCart], NOW);
assert.equal(result.state, "unconfirmed");
assert.equal(
  result.reason,
  "order_before_attempt",
  "a prior same-cart paid order cannot confirm a new attempt",
);

result = evaluateCheckout(
  marker,
  [
    paidOrder({
      isPaid: false,
      createdAt: new Date(NOW - 30_000).toISOString(),
    }),
  ],
  NOW,
);
assert.equal(result.state, "pending");
assert.equal(result.reason, "unpaid_match");

result = evaluateCheckout(marker, [], NOW);
assert.equal(result.state, "pending");
assert.equal(result.reason, "awaiting_confirmation");

result = evaluateCheckout(
  marker,
  [],
  NOW + CHECKOUT_POLL_WINDOW_MS + 1,
);
assert.equal(result.state, "unconfirmed");
assert.equal(result.reason, "no_paid_order");

result = evaluateCheckout(
  marker,
  [paidOrder({ createdAt: new Date(NOW - 60 * 60_000).toISOString() })],
  NOW,
);
assert.equal(
  result.state,
  "pending",
  "paid orders older than the recent-paid candidate window are not candidates",
);

const untrusted = signedMarker([{ ...attempt, clock: "app" }]);
result = evaluateCheckout(untrusted, [paidOrder()], NOW);
assert.equal(result.state, "unconfirmed");
assert.equal(result.reason, "untrusted_clock");
assert.equal(result.allTrusted, false);

result = evaluateCheckout(null, [], NOW);
assert.equal(result.state, "none");
assert.equal(result.reason, "no_marker");

result = evaluateCheckout(null, [paidOrder()], NOW);
assert.equal(result.state, "unconfirmed");
assert.equal(result.reason, "marker_required");
assert.equal(result.matchedOrderId, null);
assert.equal(result.candidates.length, 1);

const invalidEnvelope = { ...marker, version: 1 };
assert.equal(isCheckoutMarker(invalidEnvelope), false);
result = evaluateCheckout(invalidEnvelope, [], NOW);
assert.equal(result.state, "unconfirmed");
assert.equal(result.reason, "invalid_marker");

result = evaluateCheckout(
  marker,
  [paidOrder({ createdAt: undefined })],
  NOW,
);
assert.equal(result.state, "unconfirmed");
assert.equal(
  result.reason,
  "unreadable_order_time",
  "a paid order with no timestamp is not treated as absent",
);

result = evaluateCheckout(
  marker,
  [paidOrder({ createdAt: "not-a-timestamp" })],
  NOW,
);
assert.equal(result.state, "unconfirmed");
assert.equal(result.reason, "unreadable_order_time");

result = evaluateCheckout(
  marker,
  [paidOrder({ createdAt: new Date(NOW + CHECKOUT_CLOCK_SKEW_MS + 1).toISOString() })],
  NOW,
);
assert.equal(result.state, "unconfirmed");
assert.equal(
  result.reason,
  "unreadable_order_time",
  "a future-dated paid order cannot be trusted",
);

result = evaluateCheckout(
  marker,
  [paidOrder({ _id: undefined })],
  NOW,
);
assert.equal(result.state, "unconfirmed");
assert.equal(
  result.reason,
  "missing_order_id",
  "an order without an id is never reported as confirmed",
);

const lateAttempt = signedMarker([
  checkoutAttempt({
    startedAt: new Date(NOW - 20 * 60_000).toISOString(),
    issuedAt: NOW - 20 * 60_000,
  }),
]);
result = evaluateCheckout(
  lateAttempt,
  [orderFor(A, NOW - 60_000, { _id: "late-order" })],
  NOW,
);
assert.equal(result.state, "unconfirmed");
assert.equal(
  result.reason,
  "fingerprint_mismatch",
  "a paid order beyond the per-attempt match horizon is not confirmed",
);

/* -------------------------------------------------------------------------- */
/* 30-minute boundary                                                         */
/* -------------------------------------------------------------------------- */

// Attempt A is older than the candidate window; attempt B is recent. Both
// produced a paid order, but only B's order is inside the server-anchored
// 30-minute window.
const boundaryAttempt = signedMarker([
  checkoutAttempt({
    fingerprint: `${A}:1`,
    startedAt: new Date(NOW - 40 * 60_000).toISOString(),
    issuedAt: NOW - 40 * 60_000,
  }),
  checkoutAttempt({
    fingerprint: `${B}:1`,
    startedAt: new Date(NOW - 60_000).toISOString(),
    issuedAt: NOW - 60_000,
  }),
]);
const oldPaid = orderFor(A, NOW - 39.5 * 60_000, { _id: "old-paid" });
const recentPaid = orderFor(B, NOW - 30_000, { _id: "recent-paid" });

assert.equal(
  recentPaidGuard([oldPaid, recentPaid], NOW).paid.length,
  1,
  "the recent-paid guard is bounded by the 30-minute window",
);

result = evaluateCheckout(boundaryAttempt, [oldPaid, recentPaid], NOW);
assert.equal(
  result.state,
  "confirmed",
  "only the recent attempt's paid order is inside the candidate window",
);
assert.equal(result.matchedOrderId, "recent-paid");
assert.equal(
  result.candidates.length,
  1,
  "an order older than the candidate window is not returned as a candidate",
);
assert(
  CHECKOUT_RECENT_PAID_WINDOW_MS === CHECKOUT_MARKER_TTL_MS,
  "the candidate window matches the marker lifetime",
);

// LIMITATION: a duplicate payment whose paid orders straddle the 30-minute
// boundary cannot be reliably detected. The older paid order is excluded from
// the candidate set, so the two-attempt history looks like a single recent
// payment. This is documented, not treated as full duplicate detection.
result = evaluateCheckout(null, [oldPaid, recentPaid], NOW);
assert.equal(
  result.reason,
  "marker_required",
  "without a marker, the boundary produces a single-candidate result, not ambiguity",
);
assert.equal(
  result.candidates.length,
  1,
  "the pre-window paid order is invisible to the markerless guard",
);

/* -------------------------------------------------------------------------- */
/* Clock and URL helpers                                                      */
/* -------------------------------------------------------------------------- */

const upstreamHeader = "Thu, 03 Dec 2026 09:36:27 GMT";
const upstreamHeaderMs = Date.parse(upstreamHeader);
assert.deepEqual(correlationStart(upstreamHeader, upstreamHeaderMs + 30_000), {
  startedAt: "2026-12-03T09:36:27.000Z",
  clock: "upstream",
});
assert.deepEqual(
  correlationStart(upstreamHeader, upstreamHeaderMs + CHECKOUT_CLOCK_SKEW_MS + 1),
  {
    startedAt: new Date(
      upstreamHeaderMs + CHECKOUT_CLOCK_SKEW_MS + 1,
    ).toISOString(),
    clock: "app",
  },
  "a date header far from the app request time is not trusted",
);
assert.deepEqual(correlationStart(null, upstreamHeaderMs), {
  startedAt: new Date(upstreamHeaderMs).toISOString(),
  clock: "app",
});
assert.deepEqual(
  correlationStart("not-a-date", Date.parse(new Date(NOW).toISOString())),
  {
    startedAt: new Date(NOW).toISOString(),
    clock: "app",
  },
);

assert.equal(isAllowedStripeUrl("https://checkout.stripe.com/c/pay/cs_test_123"), true);
assert.equal(isAllowedStripeUrl("http://checkout.stripe.com/c/pay/cs_test_123"), false);
assert.equal(isAllowedStripeUrl("https://evil.example/cs_test_123"), false);
assert.equal(isAllowedStripeUrl("javascript:alert(1)"), false);
assert.equal(isAllowedStripeUrl("https://user:pass@checkout.stripe.com/x"), false);

assert.equal(
  isExpectedReturnUrl(
    "https://freshcart.example/allorders",
    "https://freshcart.example",
    "/allorders",
  ),
  true,
);
assert.equal(
  isExpectedReturnUrl(
    "https://freshcart.example/allorders/",
    "https://freshcart.example",
    "/allorders",
  ),
  false,
  "trailing-slash return URLs are rejected",
);
assert.equal(
  isExpectedReturnUrl(
    "https://evil.example/allorders",
    "https://freshcart.example",
    "/allorders",
  ),
  false,
);

assert.equal(
  resolveCorrelationSecret("production", undefined).ok,
  false,
  "production requires a correlation secret",
);
assert.deepEqual(resolveCorrelationSecret("production", undefined), {
  ok: false,
  reason: "missing",
});
assert.deepEqual(resolveCorrelationSecret("production", "short"), {
  ok: false,
  reason: "too_short",
});
assert.equal(
  resolveCorrelationSecret("production", SECRET).ok,
  true,
  "a long production secret is accepted",
);
assert.equal(
  resolveCorrelationSecret("development", undefined).ok,
  true,
  "local development falls back to a non-production secret",
);

assert(
  CHECKOUT_MATCH_HORIZON_MS ===
    CHECKOUT_POLL_WINDOW_MS + CHECKOUT_CONFIRMATION_GRACE_MS,
  "the match horizon is the approved poll-plus-grace window",
);

console.log("All checkout correlation tests passed.");
