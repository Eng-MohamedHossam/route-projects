import assert from "node:assert/strict";

import {
  classifyCheckoutFailure,
  isAmbiguousCheckoutOutcomeCode,
  shouldRetainCheckoutLock,
} from "./.tmp/failures.js";

console.log("\nCheckout failure classification");

const cases = [
  { status: 401, expected: "unauthorized" },
  { status: 403, expected: "unauthorized" },
  { status: 400, expected: "known" },
  { status: 422, expected: "known" },
  { status: 429, expected: "known" },
  { status: 404, expected: "cart_changed" },
  { status: 409, expected: "cart_changed" },
  { status: 0, expected: "unknown" },
  { status: 500, expected: "unknown" },
  { status: 502, expected: "unknown" },
  { status: 504, expected: "unknown" },
  { status: 418, expected: "unknown" },
];

for (const flow of ["session", "cash"]) {
  for (const { status, expected } of cases) {
    const result = classifyCheckoutFailure(flow, status);
    const resolved =
      result === "session_outcome_unknown" || result === "order_outcome_unknown"
        ? "unknown"
        : result;
    assert.equal(
      resolved,
      expected,
      `${flow} status ${status} classifies as ${expected} (got ${result})`,
    );
    if (expected === "unknown") {
      assert.equal(
        result,
        flow === "session" ? "session_outcome_unknown" : "order_outcome_unknown",
        `${flow} ambiguous failures use the flow-specific unknown code`,
      );
    }
  }
}

assert.equal(
  classifyCheckoutFailure("session", 502, "network_error"),
  "session_outcome_unknown",
);
assert.equal(
  classifyCheckoutFailure("cash", 504, "upstream_error"),
  "order_outcome_unknown",
);
assert.equal(
  classifyCheckoutFailure("cash", 400, "validation_error"),
  "known",
  "deterministic validation errors remain known failures",
);

assert.equal(
  isAmbiguousCheckoutOutcomeCode("session_outcome_unknown"),
  true,
  "a session unknown outcome is ambiguous",
);
assert.equal(
  isAmbiguousCheckoutOutcomeCode("order_outcome_unknown"),
  true,
  "an order unknown outcome is ambiguous",
);
assert.equal(
  isAmbiguousCheckoutOutcomeCode("cart_changed"),
  false,
  "a known cart failure is not ambiguous",
);

const retentionCases = [
  {
    input: { mutationStarted: false, isApiError: true, code: "internal_error" },
    expected: false,
    label: "a pre-mutation failure releases the lock",
  },
  {
    input: { mutationStarted: true, isApiError: true, code: "cart_changed" },
    expected: false,
    label: "a known upstream rejection releases the lock",
  },
  {
    input: {
      mutationStarted: true,
      isApiError: true,
      code: "session_outcome_unknown",
    },
    expected: true,
    label: "a session unknown outcome retains the lock",
  },
  {
    input: {
      mutationStarted: true,
      isApiError: true,
      code: "order_outcome_unknown",
    },
    expected: true,
    label: "an order unknown outcome retains the lock",
  },
  {
    input: { mutationStarted: true, isApiError: true, code: "internal_error" },
    expected: true,
    label: "an unexpected post-mutation error retains the lock",
  },
  {
    input: { mutationStarted: true, isApiError: false },
    expected: true,
    label: "a non-API post-mutation error retains the lock",
  },
];

for (const { input, expected, label } of retentionCases) {
  assert.equal(shouldRetainCheckoutLock(input), expected, label);
}

console.log("All checkout failure-classification tests passed.");
