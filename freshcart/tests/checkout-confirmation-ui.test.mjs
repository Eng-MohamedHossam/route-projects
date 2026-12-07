import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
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
