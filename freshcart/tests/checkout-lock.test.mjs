import assert from "node:assert/strict";

import {
  acquireCheckoutLock,
  checkoutLockKey,
  releaseCheckoutLock,
  releaseCheckoutLockAfterOutcome,
  resetCheckoutLocksForTests,
  resolveCheckoutDeadlineMs,
  CHECKOUT_LOCK_TTL_MS,
  CHECKOUT_REQUEST_DEADLINE_MAX_MS,
  CHECKOUT_REQUEST_DEADLINE_MIN_MS,
  CHECKOUT_REQUEST_DEADLINE_MS,
} from "./.tmp/lock.js";

console.log("\nCheckout lock rules");

resetCheckoutLocksForTests();

const key = checkoutLockKey("user-1");
assert.equal(key, "checkout:user-1", "one shared key per user");

assert(
  CHECKOUT_REQUEST_DEADLINE_MS < CHECKOUT_LOCK_TTL_MS,
  "the hard request deadline is shorter than the lock TTL",
);

assert.equal(
  resolveCheckoutDeadlineMs(undefined),
  CHECKOUT_REQUEST_DEADLINE_MS,
  "the default deadline is used when no override is configured",
);
assert.equal(
  resolveCheckoutDeadlineMs(""),
  CHECKOUT_REQUEST_DEADLINE_MS,
  "an empty override uses the default deadline",
);
assert.equal(
  resolveCheckoutDeadlineMs("1500"),
  1500,
  "a short override is accepted for testing",
);
assert.equal(
  resolveCheckoutDeadlineMs(Number.NaN),
  CHECKOUT_REQUEST_DEADLINE_MS,
  "a non-numeric override uses the default deadline",
);
assert.equal(
  resolveCheckoutDeadlineMs(-5000),
  CHECKOUT_REQUEST_DEADLINE_MS,
  "a negative override uses the default deadline",
);
assert.equal(
  resolveCheckoutDeadlineMs("1"),
  CHECKOUT_REQUEST_DEADLINE_MIN_MS,
  "an override below the minimum is clamped up",
);
assert.equal(
  resolveCheckoutDeadlineMs("999999"),
  CHECKOUT_REQUEST_DEADLINE_MAX_MS,
  "an override above the maximum is clamped down",
);

const first = acquireCheckoutLock(key, 1000);
assert.equal(typeof first, "string");
const concurrent = acquireCheckoutLock(key, 1000);
assert.equal(concurrent, null, "a concurrent request is rejected");

// COD and card-session creation share the same key, so they cannot overlap.
const sameKeyAgain = checkoutLockKey("user-1");
assert.equal(sameKeyAgain, key, "cash and card flows contend for one lock");
assert.equal(
  acquireCheckoutLock(sameKeyAgain, 1000),
  null,
  "a card request is blocked while a cash request holds the lock",
);

assert.equal(
  releaseCheckoutLock(key, "wrong-token"),
  false,
  "a wrong token cannot release the lock",
);
assert.equal(
  releaseCheckoutLockAfterOutcome(key, first, true),
  false,
  "an ambiguous outcome retains the lock",
);
assert.equal(
  acquireCheckoutLock(key, 1000),
  null,
  "the retained lock still blocks a rapid retry",
);
assert.equal(releaseCheckoutLock(key, first), true);
assert.equal(releaseCheckoutLock(key, first), false, "release is idempotent");

const reacquired = acquireCheckoutLock(key, 1001);
assert.equal(typeof reacquired, "string");
assert.equal(
  acquireCheckoutLock(key, 1001 + CHECKOUT_LOCK_TTL_MS - 1),
  null,
  "the lock is still held before TTL expiry",
);

const afterExpiry = acquireCheckoutLock(key, 1001 + CHECKOUT_LOCK_TTL_MS + 1);
assert.equal(typeof afterExpiry, "string", "an expired lock can be replaced");
assert.equal(
  releaseCheckoutLock(key, reacquired),
  false,
  "a stale token cannot release a newer lock",
);
assert.equal(
  releaseCheckoutLockAfterOutcome(key, reacquired, false),
  false,
  "a stale token cannot release a newer lock even for a clean outcome",
);
assert.equal(releaseCheckoutLock(key, afterExpiry), true);
assert.equal(
  releaseCheckoutLockAfterOutcome(key, afterExpiry, false),
  false,
  "an already-released lock cannot be released twice",
);

console.log("All checkout lock tests passed.");
