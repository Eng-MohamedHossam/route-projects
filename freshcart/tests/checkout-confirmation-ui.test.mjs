import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  checkoutReentryView,
  dismissPaymentStatus,
  paymentStatusPanelMode,
} from "./.tmp/confirmation-ui.js";

console.log("\nCheckout confirmation UI state");

assert.equal(
  paymentStatusPanelMode({
    markerLoaded: false,
    dismissed: false,
    hasEvaluation: false,
    isError: false,
  }),
  "hidden",
  "nothing renders before the marker is loaded",
);

assert.equal(
  paymentStatusPanelMode({
    markerLoaded: true,
    dismissed: false,
    hasEvaluation: false,
    isError: false,
  }),
  "loading",
  "a pending first check does not render a stale panel",
);

assert.equal(
  paymentStatusPanelMode({
    markerLoaded: true,
    dismissed: false,
    hasEvaluation: true,
    isError: false,
  }),
  "evaluation",
  "a successful check renders its evaluation",
);

assert.equal(
  paymentStatusPanelMode({
    markerLoaded: true,
    dismissed: false,
    hasEvaluation: true,
    isError: true,
  }),
  "error",
  "a failed check takes precedence over stale evaluation data",
);

assert.equal(
  paymentStatusPanelMode({
    markerLoaded: true,
    dismissed: true,
    hasEvaluation: true,
    isError: true,
  }),
  "hidden",
  "dismissing hides the panel even when the latest check failed",
);

console.log("\nCheckout re-entry gating");
{
  const base = {
    markerLoaded: true,
    hasMarkerAttempts: false,
    uncertainSession: false,
    paymentMethod: "card",
    reentryConfirmed: false,
  };

  assert.deepEqual(
    checkoutReentryView({ ...base, markerLoaded: false }),
    { hasPreviousAttempt: false, reentryWarning: false, cardBlocked: true },
    "card checkout waits for the marker before it can start",
  );

  assert.deepEqual(
    checkoutReentryView(base),
    { hasPreviousAttempt: false, reentryWarning: false, cardBlocked: false },
    "a fresh card checkout is not blocked when no attempt belongs to this user",
  );

  assert.deepEqual(
    checkoutReentryView({ ...base, paymentMethod: "cash" }),
    { hasPreviousAttempt: false, reentryWarning: false, cardBlocked: false },
    "cash checkout never depends on marker state",
  );

  assert.deepEqual(
    checkoutReentryView({ ...base, hasMarkerAttempts: true }),
    { hasPreviousAttempt: true, reentryWarning: true, cardBlocked: true },
    "a verified previous attempt warns and blocks until acknowledged",
  );

  assert.deepEqual(
    checkoutReentryView({
      ...base,
      hasMarkerAttempts: true,
      reentryConfirmed: true,
    }),
    { hasPreviousAttempt: true, reentryWarning: true, cardBlocked: false },
    "acknowledging a previous attempt unblocks the card form but keeps the warning",
  );

  assert.deepEqual(
    checkoutReentryView({ ...base, uncertainSession: true }),
    { hasPreviousAttempt: true, reentryWarning: true, cardBlocked: true },
    "an uncertain session warns even when the marker is absent",
  );

  // The regression under test: a marker that failed ownership verification is
  // surfaced as `hasMarkerAttempts: false`, so another account's stale marker
  // must not warn or block a legitimate new checkout.
  assert.deepEqual(
    checkoutReentryView({ ...base, hasMarkerAttempts: false }),
    { hasPreviousAttempt: false, reentryWarning: false, cardBlocked: false },
    "a wrong-user marker that was hidden does not block a new checkout",
  );
}

const marker = { version: 2, signature: "a".repeat(64), attempts: [] };
const dismissed = dismissPaymentStatus({ marker, dismissed: false });
assert.equal(dismissed.dismissed, true, "dismiss marks the panel hidden");
assert.equal(dismissed.marker, marker, "dismiss preserves the marker");
assert.equal(
  dismissPaymentStatus({ marker: null, dismissed: false }).marker,
  null,
  "dismissing without a marker stays markerless",
);

// There is no DOM test harness in this project. These source-contract checks
// guard the two regressions: dismissal must not clear storage, and a failed
// confirmation check must have an explicit retry wiring.
const source = readFileSync(
  new URL("../src/components/orders/orders-view.tsx", import.meta.url),
  "utf8",
);

assert.equal(
  source.includes("clearCheckoutMarker"),
  false,
  "the orders view never clears the marker on dismissal",
);
assert.equal(
  source.includes("confirmationQuery.isError"),
  true,
  "the view detects confirmation-query failures",
);
assert.equal(
  source.includes("onRetry={retryConfirmation}"),
  true,
  "the error panel wires an explicit confirmation retry",
);
assert.equal(
  source.includes("useVerifiedCheckoutMarker"),
  true,
  "the orders view verifies marker ownership before using it",
);
assert.equal(
  source.includes("readCheckoutMarker"),
  false,
  "the orders view never trusts the raw stored marker",
);

const checkoutSource = readFileSync(
  new URL("../src/components/checkout/checkout-view.tsx", import.meta.url),
  "utf8",
);
assert.equal(
  checkoutSource.includes("useVerifiedCheckoutMarker"),
  true,
  "the checkout view verifies marker ownership before warning",
);
assert.equal(
  checkoutSource.includes("readCheckoutMarker"),
  false,
  "the checkout view never trusts the raw stored marker",
);
assert.equal(
  checkoutSource.includes("checkoutReentryView"),
  true,
  "the checkout view derives its warning/block state from the pure helper",
);

const cartSource = readFileSync(
  new URL("../src/components/cart/cart-view.tsx", import.meta.url),
  "utf8",
);
assert.equal(
  cartSource.includes("useVerifiedCheckoutMarker"),
  true,
  "the cart notice only appears for a server-verified marker",
);
assert.equal(
  cartSource.includes("readCheckoutMarker"),
  false,
  "the cart never trusts the raw stored marker",
);

const hookSource = readFileSync(
  new URL("../src/lib/query/checkout-marker.ts", import.meta.url),
  "utf8",
);
assert.equal(
  hookSource.includes("sessionKey"),
  true,
  "the hook revalidates when the authenticated session changes",
);
assert.equal(
  hookSource.includes("clearCheckoutMarker"),
  false,
  "a marker that failed verification is hidden, not deleted",
);
