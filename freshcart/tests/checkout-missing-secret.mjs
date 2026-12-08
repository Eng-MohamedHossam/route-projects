import {
  assert,
  jsonHeaders,
  registerAccount,
  request,
  uniqueAccount,
  waitForServer,
} from "./lib.mjs";

/**
 * Missing-secret fail-closed behaviour at the route level.
 *
 * The independent recent-paid guard runs before the signing secret is read, so
 * two paid orders are still reported as ambiguous even when confirmation is
 * otherwise unavailable. With no paid candidate, the response is
 * verification_unavailable rather than a false confirmation.
 */

const MOCK = process.env.MOCK_URL;
if (!MOCK) throw new Error("MOCK_URL is required");

function authHeaders(cookie, extra = {}) {
  return jsonHeaders({ Cookie: cookie, ...extra });
}

async function setOrders(userId, specs) {
  const response = await fetch(`${MOCK}/__mock/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId, orders: specs }),
  });
  assert(response.ok, "synthetic order state is set");
}

async function confirm(cookies, marker) {
  return request("/api/orders/confirmation", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify(marker ? { marker } : {}),
  });
}

await waitForServer();

console.log("\nA. Two paid orders stay ambiguous when the secret is missing");
{
  const account = await registerAccount(uniqueAccount());
  await setOrders(account.id, [{ ageMs: 30_000 }, { ageMs: 60_000 }]);

  const result = await confirm(account.cookies, null);
  assert(result.response.status === 200, "confirmation still returns 200");
  assert(
    /no-store/i.test(result.response.headers.get("cache-control") ?? ""),
    "confirmation remains no-store",
  );
  assert(
    result.body.evaluation?.state === "ambiguous",
    "two paid orders are ambiguous without a signing secret",
  );
  assert(
    result.body.evaluation?.reason === "multiple_paid_orders",
    "the ambiguity reason is multiple_paid_orders",
  );
  assert(
    result.body.evaluation?.matchedOrderId === null &&
      result.body.matchedOrder === null,
    "no order is selected without a signing secret",
  );
}

console.log("\nB. A forged marker cannot hide the second paid order");
{
  const account = await registerAccount(uniqueAccount());
  await setOrders(account.id, [{ ageMs: 30_000 }, { ageMs: 90_000 }]);

  const forged = {
    version: 2,
    createdAt: Date.now(),
    sequence: 1,
    attempts: [
      {
        startedAt: new Date(Date.now() - 60_000).toISOString(),
        clock: "upstream",
        fingerprint: `${"a".repeat(24)}:1`,
        itemCount: 1,
        subtotal: 149,
        issuedAt: Date.now() - 60_000,
      },
    ],
    signature: "0".repeat(64),
  };

  const result = await confirm(account.cookies, forged);
  assert(
    result.body.evaluation?.state === "ambiguous",
    "a forged marker is ignored while the paid-order guard runs",
  );
  assert(
    result.body.evaluation?.reason === "multiple_paid_orders",
    "the guard takes precedence over signature verification",
  );
}

console.log("\nC. No paid order fails closed to verification_unavailable");
{
  const account = await registerAccount(uniqueAccount());
  await setOrders(account.id, []);

  const result = await confirm(account.cookies, null);
  assert(
    result.body.evaluation?.state === "unconfirmed",
    "no candidate cannot produce a confirmed state",
  );
  assert(
    result.body.evaluation?.reason === "verification_unavailable",
    "a missing secret fails closed when there is no guard result",
  );
  assert(
    result.body.matchedOrder === null && result.body.candidates.length === 0,
    "no order data is returned when verification is unavailable",
  );
}

console.log("\nD. Marker ownership fails closed when the secret is missing");
{
  const account = await registerAccount(uniqueAccount());
  const forged = {
    version: 2,
    createdAt: Date.now(),
    sequence: 1,
    attempts: [
      {
        startedAt: new Date(Date.now() - 60_000).toISOString(),
        clock: "upstream",
        fingerprint: `${"a".repeat(24)}:1`,
        itemCount: 1,
        subtotal: 149,
        issuedAt: Date.now() - 60_000,
      },
    ],
    signature: "0".repeat(64),
  };

  const result = await request("/api/checkout/marker", {
    method: "POST",
    headers: authHeaders(account.cookies),
    body: JSON.stringify({ marker: forged }),
  });

  assert(result.response.status === 200, "the ownership route still answers");
  assert(
    /no-store/i.test(result.response.headers.get("cache-control") ?? ""),
    "the ownership route remains no-store",
  );
  assert(
    result.body.status === "unavailable",
    "a missing secret reports unavailable, never valid",
  );
  assert(
    !JSON.stringify(result.body).includes(forged.signature),
    "the signature is never echoed when verification is unavailable",
  );
}

console.log("\nAll missing-secret confirmation tests passed.");
