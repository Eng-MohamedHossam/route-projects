import {
  assert,
  jsonHeaders,
  registerAccount,
  request,
  uniqueAccount,
  waitForServer,
} from "./lib.mjs";

/**
 * Route-level confirmation tests against a synthetic upstream. These exercise
 * the real BFF route, session verification, ownership filtering, the independent
 * recent-paid guard, and marker verification. No marker may hide a second paid
 * order, regardless of whether it is missing, rolled back, or invalid.
 */

const MOCK = process.env.MOCK_URL;
if (!MOCK) throw new Error("MOCK_URL is required");

const ADDRESS = {
  name: "FreshCart Test",
  details: "12 Checkout Street",
  phone: "01012345678",
  city: "Cairo",
};

function authHeaders(cookie, extra = {}) {
  return jsonHeaders({ Cookie: cookie, ...extra });
}

function noStore(response, label) {
  assert(
    /no-store/i.test(response.headers.get("cache-control") ?? ""),
    `${label} is not publicly cacheable`,
  );
}

async function setOrders(userId, specs) {
  const response = await fetch(`${MOCK}/__mock/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId, orders: specs }),
  });
  assert(response.ok, `synthetic order state is set for ${userId.slice(0, 6)}`);
}

async function configure(delays) {
  const response = await fetch(`${MOCK}/__mock/config`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(delays),
  });
  assert(response.ok, "synthetic upstream delays are configured");
}

async function mockStats() {
  const response = await fetch(`${MOCK}/__mock/stats`);
  assert(response.ok, "synthetic upstream stats are available");
  return response.json();
}

async function createMarker(cookies, existingMarker) {
  const response = await request("/api/checkout/session", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify({
      shippingAddress: ADDRESS,
      ...(existingMarker ? { marker: existingMarker } : {}),
    }),
  });
  assert(
    response.response.status === 200,
    `a synthetic checkout session is created (got ${response.response.status})`,
  );
  noStore(response.response, "synthetic session creation");
  return response.body.marker;
}

async function confirm(cookies, marker) {
  return request("/api/orders/confirmation", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify(marker ? { marker } : {}),
  });
}

function flipSignature(marker) {
  const last = marker.signature.slice(-1);
  const next = last === "0" ? "1" : "0";
  return {
    ...marker,
    signature: marker.signature.slice(0, -1) + next,
  };
}

function assertAmbiguous(result, label) {
  assert(
    result.response.status === 200,
    `${label} returns 200 (got ${result.response.status})`,
  );
  noStore(result.response, label);
  assert(
    result.body.evaluation?.state === "ambiguous",
    `${label} is ambiguous (got ${result.body.evaluation?.state})`,
  );
  assert(
    result.body.evaluation?.reason === "multiple_paid_orders",
    `${label} reports multiple_paid_orders`,
  );
  assert(
    result.body.evaluation?.matchedOrderId === null &&
      result.body.matchedOrder === null,
    `${label} never selects a paid order`,
  );
  assert(
    result.body.candidates?.length === 2,
    `${label} returns both paid candidates`,
  );
}

await waitForServer();

console.log("\nA. Two recent paid orders are ambiguous without a marker");
{
  const account = await registerAccount(uniqueAccount());
  await setOrders(account.id, [{ ageMs: 30_000 }, { ageMs: 45_000 }]);

  const result = await confirm(account.cookies, null);
  assertAmbiguous(result, "no marker with two paid orders");
}

console.log("\nB. A rolled-back genuine marker cannot hide a second paid order");
{
  const account = await registerAccount(uniqueAccount());
  const firstMarker = await createMarker(account.cookies);
  const secondMarker = await createMarker(account.cookies, firstMarker);

  assert(firstMarker.sequence === 1, "the first marker is sequence 1");
  assert(secondMarker.sequence === 2, "the appended marker is sequence 2");
  assert(
    secondMarker.attempts.length === 2,
    "the appended marker carries both attempts",
  );

  await setOrders(account.id, [{ ageMs: 30_000 }, { ageMs: 50_000 }]);

  const rolledBack = await confirm(account.cookies, firstMarker);
  assertAmbiguous(rolledBack, "rolled-back marker with two paid orders");

  const current = await confirm(account.cookies, secondMarker);
  assertAmbiguous(current, "current marker with two paid orders");
}

console.log("\nC. An invalid signature cannot hide a second paid order");
{
  const account = await registerAccount(uniqueAccount());
  const marker = await createMarker(account.cookies);
  await setOrders(account.id, [{ ageMs: 20_000 }, { ageMs: 40_000 }]);

  const result = await confirm(account.cookies, flipSignature(marker));
  assertAmbiguous(result, "invalid signature with two paid orders");
  assert(
    !JSON.stringify(result.body).includes(marker.signature),
    "the invalid signature is never echoed",
  );
}

console.log("\nD. No marker with exactly one paid order requires a marker");
{
  const account = await registerAccount(uniqueAccount());
  await setOrders(account.id, [{ ageMs: 30_000 }]);

  const result = await confirm(account.cookies, null);
  assert(result.response.status === 200, "a markerless evaluation returns 200");
  noStore(result.response, "markerless confirmation");
  assert(
    result.body.evaluation?.state === "unconfirmed",
    "one paid order without a marker is unconfirmed",
  );
  assert(
    result.body.evaluation?.reason === "marker_required",
    "one paid order without a marker reports marker_required",
  );
  assert(
    result.body.evaluation?.matchedOrderId === null &&
      result.body.matchedOrder === null,
    "marker_required never selects the paid order",
  );
  assert(
    result.body.candidates?.length === 1,
    "the single recent paid order is still returned as a candidate",
  );
}

console.log("\nE. No marker and no paid order is a clean none state");
{
  const account = await registerAccount(uniqueAccount());
  await setOrders(account.id, []);

  const result = await confirm(account.cookies, null);
  assert(result.response.status === 200, "an empty-history evaluation returns 200");
  noStore(result.response, "empty history confirmation");
  assert(
    result.body.evaluation?.state === "none",
    "no marker and no paid order is none",
  );
  assert(
    result.body.evaluation?.reason === "no_marker",
    "no marker and no paid order reports no_marker",
  );
  assert(
    result.body.matchedOrder === null && result.body.candidates.length === 0,
    "no candidates or matched order are returned",
  );
}

console.log("\nF. Ownership filtering still applies to synthetic orders");
{
  const account = await registerAccount(uniqueAccount());
  const other = await registerAccount(uniqueAccount());
  await setOrders(other.id, [{ ageMs: 20_000 }, { ageMs: 25_000 }]);

  const result = await confirm(account.cookies, null);
  assert(
    result.body.evaluation?.state === "none" &&
      result.body.evaluation?.reason === "no_marker",
    "another user's paid orders are not visible",
  );
  assert(
    result.body.candidates.length === 0,
    "another user's orders are never returned as candidates",
  );
}

console.log("\nG. A unique matching paid order is confirmed by the route");
{
  const account = await registerAccount(uniqueAccount());
  const marker = await createMarker(account.cookies);
  const matchedId = "e".repeat(24);
  await setOrders(account.id, [{ id: matchedId, ageMs: 1_000 }]);

  const result = await confirm(account.cookies, marker);
  assert(
    result.response.status === 200,
    `a matching confirmation returns 200 (got ${result.response.status})`,
  );
  noStore(result.response, "confirmed confirmation");
  assert(
    result.body.evaluation?.state === "confirmed",
    `the route returns confirmed (got ${result.body.evaluation?.state})`,
  );
  assert(
    result.body.evaluation?.reason === "confirmed_match",
    "the route reports confirmed_match",
  );
  assert(
    result.body.evaluation?.matchedOrderId === matchedId,
    "the evaluation identifies the matching order",
  );
  assert(
    result.body.matchedOrder?._id === matchedId,
    "the route serializes the matched order",
  );
  assert(
    result.body.matchedOrder?.user?._id === account.id,
    "the matched order belongs to the verified session user",
  );
  assert(
    result.body.matchedOrder?.paymentMethodType === "card" &&
      result.body.matchedOrder?.isPaid === true,
    "the matched order is a paid card order",
  );
  assert(
    result.body.candidates?.length === 1,
    "only the single matching paid order is returned",
  );
}

console.log("\nH. Oversized confirmation bodies are rejected before order lookup");
{
  const account = await registerAccount(uniqueAccount());
  const before = await mockStats();

  const oversized = await request("/api/orders/confirmation", {
    method: "POST",
    headers: authHeaders(account.cookies),
    body: JSON.stringify({ padding: "x".repeat(70 * 1024) }),
  });
  assert(
    oversized.response.status === 413,
    `an oversized body returns 413 (got ${oversized.response.status})`,
  );
  assert(
    oversized.body?.code === "bad_request",
    "the oversized body uses the safe bad_request code",
  );
  assert(
    !/stack|axios|token/i.test(JSON.stringify(oversized.body)),
    "the oversized response leaks no internals",
  );

  const afterLength = await mockStats();
  assert(
    afterLength.orderListReads === before.orderListReads,
    "no order lookup occurs after a length-based 413",
  );

  // A chunked body has no Content-Length. The BFF must stop reading once the
  // byte cap is crossed instead of buffering the whole stream.
  const chunk = new TextEncoder().encode("x".repeat(8 * 1024));
  const stream = new ReadableStream({
    start(controller) {
      for (let index = 0; index < 10; index += 1) {
        controller.enqueue(chunk);
      }
      controller.close();
    },
  });
  const chunked = await request("/api/orders/confirmation", {
    method: "POST",
    headers: authHeaders(account.cookies),
    body: stream,
    duplex: "half",
  });
  assert(
    chunked.response.status === 413,
    `a chunked oversized body returns 413 (got ${chunked.response.status})`,
  );

  const afterChunked = await mockStats();
  assert(
    afterChunked.orderListReads === before.orderListReads,
    "no order lookup occurs after a chunked 413",
  );
}

await configure({ cartDelayMs: 0, sessionDelayMs: 0 });

console.log("\nAll synthetic confirmation tests passed.");
