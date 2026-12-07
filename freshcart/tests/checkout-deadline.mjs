import {
  assert,
  jsonHeaders,
  registerAccount,
  request,
  uniqueAccount,
  waitForServer,
} from "./lib.mjs";

/**
 * Route-level deadline and lock-retention tests.
 *
 * The Next server for this suite is started with
 * `CHECKOUT_REQUEST_DEADLINE_MS=1500`. The synthetic upstream can delay the
 * cart read (pre-mutation) or the payment mutation (post-mutation).
 */

const MOCK = process.env.MOCK_URL;
if (!MOCK) throw new Error("MOCK_URL is required");

const ADDRESS = {
  name: "FreshCart Test",
  details: "12 Checkout Street",
  phone: "01012345678",
  city: "Cairo",
};

function authHeaders(cookie) {
  return jsonHeaders({ Cookie: cookie });
}

async function configure(delays) {
  const response = await fetch(`${MOCK}/__mock/config`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(delays),
  });
  assert(response.ok, "the synthetic upstream delays are configured");
}

async function post(path, cookie) {
  return request(path, {
    method: "POST",
    headers: authHeaders(cookie),
    body: JSON.stringify({ shippingAddress: ADDRESS }),
  });
}

await waitForServer();

console.log("\nA. A post-mutation deadline retains the checkout lock");
{
  const account = await registerAccount(uniqueAccount());
  await configure({ cartDelayMs: 0, sessionDelayMs: 5000, cashDelayMs: 0 });

  const first = await post("/api/checkout/session", account.cookies);
  assert(
    first.response.status === 502,
    `a timed-out session creation returns 502 (got ${first.response.status})`,
  );
  assert(
    first.body.code === "session_outcome_unknown",
    "the timed-out session outcome is unknown",
  );
  assert(
    /no-store/i.test(first.response.headers.get("cache-control") ?? ""),
    "the timed-out response is no-store",
  );
  assert(
    !JSON.stringify(first.body).includes("checkout.stripe.com"),
    "a timed-out session never leaks a Stripe URL",
  );

  const second = await post("/api/checkout/session", account.cookies);
  assert(
    second.response.status === 409 && second.body.code === "checkout_in_progress",
    `the retained lock blocks an immediate retry (got ${second.response.status})`,
  );
}

console.log("\nB. A pre-mutation deadline releases the checkout lock");
{
  const account = await registerAccount(uniqueAccount());
  await configure({ cartDelayMs: 5000, sessionDelayMs: 0, cashDelayMs: 0 });

  const first = await post("/api/checkout/session", account.cookies);
  assert(
    first.response.status === 502,
    `a timed-out cart read returns 502 (got ${first.response.status})`,
  );
  assert(
    first.body.code === "session_outcome_unknown",
    "a pre-mutation timeout is still an unknown outcome",
  );

  const second = await post("/api/checkout/session", account.cookies);
  assert(
    second.response.status !== 409,
    "a pre-mutation failure does not retain the lock",
  );
  assert(
    second.body.code === "session_outcome_unknown",
    "the retry reaches the upstream instead of being rejected by a retained lock",
  );
}

console.log("\nC. A post-mutation cash deadline retains the checkout lock");
{
  const account = await registerAccount(uniqueAccount());
  await configure({ cartDelayMs: 0, sessionDelayMs: 0, cashDelayMs: 5000 });

  const first = await post("/api/checkout/cash", account.cookies);
  assert(
    first.response.status === 502,
    `a timed-out cash order returns 502 (got ${first.response.status})`,
  );
  assert(
    first.body.code === "order_outcome_unknown",
    "the timed-out order outcome is unknown",
  );

  const second = await post("/api/checkout/cash", account.cookies);
  assert(
    second.response.status === 409 && second.body.code === "checkout_in_progress",
    "the retained cash lock blocks an immediate retry",
  );
}

await configure({ cartDelayMs: 0, sessionDelayMs: 0, cashDelayMs: 0 });

console.log("\nAll checkout deadline tests passed.");
