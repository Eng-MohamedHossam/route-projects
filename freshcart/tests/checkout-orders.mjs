import {
  BASE,
  ORIGIN,
  assert,
  jsonHeaders,
  registerAccount,
  request,
  uniqueAccount,
  waitForServer,
} from "./lib.mjs";

await waitForServer();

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

function lines(body) {
  return body?.data?.products ?? [];
}

function lineCount(body) {
  return lines(body).length;
}

async function addProduct(cookies, productId, label) {
  const added = await request("/api/cart", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify({ productId }),
  });
  assert(added.response.status === 200, `${label} adds a product to the cart`);
  noStore(added.response, `${label} cart add`);
  return added;
}

async function orders(cookies) {
  return request("/api/orders", { headers: { Cookie: cookies } });
}

function assertNoSessionSecrets(body, label) {
  const serialized = JSON.stringify(body);
  assert(
    !serialized.includes("success_url") && !serialized.includes("cancel_url"),
    `${label} never returns Stripe return URLs`,
  );
  assert(
    !serialized.includes('"session"'),
    `${label} never returns the upstream session envelope`,
  );
}

console.log("\nA. Checkout and orders require a verified session");
{
  for (const path of ["/api/orders", "/api/addresses"]) {
    const read = await request(path);
    assert(
      read.response.status === 401,
      `unauthenticated GET ${path} returns 401 (got ${read.response.status})`,
    );
    noStore(read.response, `unauthenticated GET ${path}`);
  }

  for (const path of ["/api/checkout/cash", "/api/checkout/session"]) {
    const mutation = await request(path, {
      method: "POST",
      headers: jsonHeaders(),
      body: JSON.stringify({ shippingAddress: ADDRESS }),
    });
    assert(
      mutation.response.status === 401,
      `unauthenticated POST ${path} returns 401 (got ${mutation.response.status})`,
    );
    noStore(mutation.response, `unauthenticated POST ${path}`);
  }

  const invalidSession = await request("/api/orders", {
    headers: { Cookie: "fc_token=not-a-real-token" },
  });
  assert(
    invalidSession.response.status === 401,
    "an invalid session cannot read orders",
  );

  for (const path of ["/checkout", "/allorders"]) {
    const response = await fetch(`${BASE}${path}`, { redirect: "manual" });
    assert(
      response.status >= 300 && response.status < 400,
      `guest ${path} redirects (got ${response.status})`,
    );
    const location = response.headers.get("location") ?? "";
    assert(
      location.includes("/login") && location.includes("next="),
      `guest ${path} redirects to login with a return path`,
    );
  }
}

console.log("\nB. CSRF and request validation");
const sessionAccount = uniqueAccount();
const sessionRegistered = await registerAccount(sessionAccount);
const sessionCookies = sessionRegistered.cookies;
const sessionToken = cookieValue(sessionRegistered.response, "fc_token");
assert(Boolean(sessionToken), "the checkout account has a session token");

{
  const evil = await request("/api/checkout/session", {
    method: "POST",
    headers: authHeaders(sessionCookies, { Origin: "https://evil.example" }),
    body: JSON.stringify({ shippingAddress: ADDRESS }),
  });
  assert(
    evil.response.status === 403,
    `cross-origin session creation is blocked (got ${evil.response.status})`,
  );
  assertNoSessionSecrets(evil.body, "cross-origin rejection");

  const missing = await request("/api/checkout/cash", {
    method: "POST",
    headers: authHeaders(sessionCookies),
    body: JSON.stringify({}),
  });
  assert(missing.response.status === 400, "a missing address returns 400");
  assert(
    missing.body.code === "validation_error",
    "a missing address is a validation error",
  );

  for (const shippingAddress of [
    { ...ADDRESS, details: "x" },
    { ...ADDRESS, phone: "abc" },
    { ...ADDRESS, city: "" },
  ]) {
    const invalid = await request("/api/checkout/cash", {
      method: "POST",
      headers: authHeaders(sessionCookies),
      body: JSON.stringify({ shippingAddress }),
    });
    assert(
      invalid.response.status === 400,
      `invalid address ${JSON.stringify(shippingAddress)} returns 400 (got ${invalid.response.status})`,
    );
  }

  const nonJson = await request("/api/checkout/cash", {
    method: "POST",
    headers: {
      Origin: ORIGIN,
      Cookie: sessionCookies,
      "Content-Type": "text/plain",
    },
    body: "shippingAddress=1",
  });
  assert(nonJson.response.status === 415, "non-JSON checkout bodies return 415");

  const badJson = await request("/api/checkout/cash", {
    method: "POST",
    headers: {
      Origin: ORIGIN,
      Cookie: sessionCookies,
      "Content-Type": "application/json",
    },
    body: "{",
  });
  assert(badJson.response.status === 400, "invalid JSON checkout bodies return 400");
}

console.log("\nC. Saved addresses are session-scoped and read-only");
{
  const addresses = await request("/api/addresses", {
    headers: { Cookie: sessionCookies },
  });
  assert(addresses.response.status === 200, "saved addresses can be read");
  noStore(addresses.response, "GET /api/addresses");
  assert(Array.isArray(addresses.body.data), "addresses return an array");
  assert(
    !JSON.stringify(addresses.body).includes(sessionToken),
    "address responses never contain the session JWT",
  );

  const second = await request("/api/addresses", {
    headers: { Cookie: sessionCookies },
  });
  assert(
    second.response.status === 200,
    "the address list is safe to request repeatedly",
  );
}

console.log("\nD. Stripe session creation is safe to inspect (no payment)");
const catalogue = await request("/api/products?limit=50");
assert(catalogue.response.ok, "catalogue is available for checkout fixtures");
const products = catalogue.body.data.filter(
  (product) => Number.isInteger(product.quantity) && product.quantity >= 5,
);
assert(products.length >= 2, "at least two in-stock products are available");
const first = products[0];
const second = products[1];

{
  await addProduct(sessionCookies, first._id, "session account");

  const before = await orders(sessionCookies);
  assert(before.response.status === 200, "orders can be read before checkout");
  const beforeCount = before.body.orders.length;

  const session = await request("/api/checkout/session", {
    method: "POST",
    headers: authHeaders(sessionCookies),
    body: JSON.stringify({ shippingAddress: ADDRESS }),
  });
  assert(
    session.response.status === 200,
    `session creation succeeds without payment (got ${session.response.status})`,
  );
  noStore(session.response, "POST /api/checkout/session");
  assert(
    typeof session.body.url === "string" &&
      session.body.url.startsWith("https://checkout.stripe.com/"),
    "the returned URL is a Stripe Checkout URL",
  );
  assert(
    Object.keys(session.body).sort().join(",") === "marker,url",
    "the session response contains only the redirect URL and a signed marker envelope",
  );
  assertNoSessionSecrets(session.body, "session success");

  const marker = session.body.marker;
  assert(marker && typeof marker === "object", "the marker envelope is present");
  assert(marker.version === 2, "the marker uses the v2 envelope");
  assert(marker.sequence === 1, "the first session issues sequence 1");
  assert(Array.isArray(marker.attempts), "the marker carries an attempt array");
  assert(marker.attempts.length === 1, "the first session records one attempt");
  assert(
    typeof marker.signature === "string" &&
      /^[a-f0-9]{64}$/i.test(marker.signature),
    "the envelope carries one server HMAC signature",
  );
  assert(
    Number.isFinite(marker.createdAt) && marker.createdAt > 0,
    "the envelope carries a server-created timestamp",
  );

  const correlation = marker.attempts[0];
  assert(
    Number.isFinite(Date.parse(correlation.startedAt)),
    "the attempt startedAt is a valid timestamp",
  );
  assert(
    correlation.clock === "upstream" || correlation.clock === "app",
    "the attempt declares its clock source",
  );
  assert(
    typeof correlation.fingerprint === "string" &&
      correlation.fingerprint.length > 0,
    "the attempt has a cart fingerprint",
  );
  assert(correlation.itemCount === 1, "the attempt counts cart units");
  assert(
    correlation.subtotal === first.price,
    "the attempt records the cart subtotal",
  );
  assert(
    correlation.clock === "upstream",
    "the live upstream provides its Date header for correlation",
  );
  assert(
    Number.isFinite(correlation.issuedAt) && correlation.issuedAt > 0,
    "the attempt carries a server-issued timestamp",
  );
  assert(
    !("signature" in correlation),
    "individual attempts are not signed separately",
  );
  assert(
    !JSON.stringify(marker).includes("secret"),
    "the envelope never exposes signing material",
  );

  const confirmation = await request("/api/orders/confirmation", {
    method: "POST",
    headers: authHeaders(sessionCookies),
    body: JSON.stringify({ marker }),
  });
  assert(
    confirmation.response.status === 200,
    `signed confirmation evaluation succeeds (got ${confirmation.response.status})`,
  );
  noStore(confirmation.response, "POST /api/orders/confirmation");
  assert(
    confirmation.body.evaluation?.state === "pending" ||
      confirmation.body.evaluation?.state === "unconfirmed",
    "a signed marker without a paid order never reports confirmed",
  );
  assert(
    confirmation.body.evaluation?.state !== "confirmed",
    "no order is confirmed before payment is observed",
  );
  assert(
    !JSON.stringify(confirmation.body).includes(correlation.signature),
    "confirmation responses never echo the signature",
  );

  const tamperedMarker = {
    ...marker,
    attempts: [
      {
        ...correlation,
        fingerprint: correlation.fingerprint.split("|")[0].replace(/:.*/, ":9"),
      },
    ],
  };
  const tampered = await request("/api/orders/confirmation", {
    method: "POST",
    headers: authHeaders(sessionCookies),
    body: JSON.stringify({ marker: tamperedMarker }),
  });
  assert(
    tampered.response.status === 200 &&
      tampered.body.evaluation.state === "unconfirmed" &&
      tampered.body.evaluation.reason === "invalid_signature",
    "a tampered correlation field is rejected as invalid_signature",
  );
  assert(
    tampered.body.matchedOrder === null,
    "a tampered marker never returns a matched paid order",
  );

  const futureMarker = {
    ...marker,
    createdAt: Date.now() + 60 * 60 * 1000,
  };
  const future = await request("/api/orders/confirmation", {
    method: "POST",
    headers: authHeaders(sessionCookies),
    body: JSON.stringify({ marker: futureMarker }),
  });
  assert(
    future.body.evaluation?.state === "unconfirmed" &&
      future.body.evaluation?.reason === "invalid_marker",
    "a future-dated marker is rejected",
  );

  const unsignedMarker = {
    ...marker,
    signature: "0".repeat(64),
  };
  const unsigned = await request("/api/orders/confirmation", {
    method: "POST",
    headers: authHeaders(sessionCookies),
    body: JSON.stringify({ marker: unsignedMarker }),
  });
  assert(
    unsigned.body.evaluation?.state === "unconfirmed" &&
      unsigned.body.evaluation?.reason === "invalid_signature",
    "a forged signature is rejected",
  );

  const anonymous = await request("/api/orders/confirmation", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({ marker }),
  });
  assert(
    anonymous.response.status === 401,
    "confirmation evaluation requires a verified session",
  );

  const otherAccount = await registerAccount(uniqueAccount());
  const wrongUser = await request("/api/orders/confirmation", {
    method: "POST",
    headers: authHeaders(otherAccount.cookies),
    body: JSON.stringify({ marker }),
  });
  assert(
    wrongUser.body.evaluation?.state === "unconfirmed" &&
      wrongUser.body.evaluation?.reason === "invalid_signature",
    "a marker signed for another user does not verify",
  );

  const cartAfter = await request("/api/cart", { headers: { Cookie: sessionCookies } });
  assert(lineCount(cartAfter.body) === 1, "session creation leaves the cart intact");
  const after = await orders(sessionCookies);
  assert(
    after.body.orders.length === beforeCount,
    "session creation does not create an order",
  );

  const secondSession = await request("/api/checkout/session", {
    method: "POST",
    headers: authHeaders(sessionCookies),
    body: JSON.stringify({ shippingAddress: ADDRESS, marker }),
  });
  assert(secondSession.response.status === 200, "a second session can be created");
  assert(
    secondSession.body.url !== session.body.url,
    "repeated session calls produce different Stripe sessions",
  );
  assert(
    secondSession.body.marker.sequence === 2,
    "a genuine submitted marker is appended with the next sequence",
  );
  assert(
    secondSession.body.marker.attempts.length === 2,
    "the appended envelope keeps both attempts",
  );
  assert(
    secondSession.body.marker.attempts[0].fingerprint === correlation.fingerprint,
    "the earlier attempt is preserved in order",
  );
  assert(
    lineCount(
      (await request("/api/cart", { headers: { Cookie: sessionCookies } })).body,
    ) === 1,
    "the cart survives repeated session creation",
  );

  const [left, right] = await Promise.all([
    request("/api/checkout/session", {
      method: "POST",
      headers: authHeaders(sessionCookies),
      body: JSON.stringify({ shippingAddress: ADDRESS }),
    }),
    request("/api/checkout/session", {
      method: "POST",
      headers: authHeaders(sessionCookies),
      body: JSON.stringify({ shippingAddress: ADDRESS }),
    }),
  ]);
  const statuses = [left.response.status, right.response.status].sort();
  assert(
    statuses[0] === 200 && statuses[1] === 409,
    `concurrent session creation is serialised in one process (got ${statuses.join(",")})`,
  );
  const conflict = left.response.status === 409 ? left : right;
  assert(
    conflict.body.code === "checkout_in_progress",
    "the concurrent session receives a checkout_in_progress code",
  );
  assert(
    !JSON.stringify(conflict.body).includes("cs_test"),
    "a session conflict never exposes a Stripe session URL or id",
  );
  assert(
    lineCount(
      (await request("/api/cart", { headers: { Cookie: sessionCookies } })).body,
    ) === 1,
    "concurrent session creation leaves the cart intact",
  );
}

// The sections below create real cash-on-delivery order records upstream.
// SKIP_COD_ORDERS=1 keeps the Stripe test-mode coverage in sections A-D while
// guaranteeing this run creates no COD records.
const SKIP_COD_ORDERS = process.env.SKIP_COD_ORDERS === "1";

if (SKIP_COD_ORDERS) {
  console.log(
    "\nE-H. [skipped] Live COD order creation and dependent ownership/lock checks " +
      "(SKIP_COD_ORDERS=1: this run creates no COD records).",
  );
} else {

console.log("\nE. Cash orders, sequential duplicates, and ordering");
const cashAccount = uniqueAccount();
const cashRegistered = await registerAccount(cashAccount);
const cashCookies = cashRegistered.cookies;

{
  await addProduct(cashCookies, first._id, "cash account");
  const firstOrder = await request("/api/checkout/cash", {
    method: "POST",
    headers: authHeaders(cashCookies),
    body: JSON.stringify({ shippingAddress: ADDRESS }),
  });
  assert(
    firstOrder.response.status === 201,
    `cash order creation succeeds (got ${firstOrder.response.status})`,
  );
  noStore(firstOrder.response, "POST /api/checkout/cash");
  assert(
    typeof firstOrder.body.order?._id === "string",
    "a cash order is returned with an id",
  );
  assert(
    firstOrder.body.order.paymentMethodType === "cash",
    "the created order is a cash order",
  );
  assert(
    firstOrder.body.order.totalOrderPrice === first.price + 20 + 100,
    "the authoritative order total includes the flat tax and shipping",
  );

  const cleared = await request("/api/cart", { headers: { Cookie: cashCookies } });
  assert(lineCount(cleared.body) === 0, "cash order creation clears the cart");

  await new Promise((resolve) => setTimeout(resolve, 750));
  await addProduct(cashCookies, second._id, "cash account second order");
  const secondOrder = await request("/api/checkout/cash", {
    method: "POST",
    headers: authHeaders(cashCookies),
    body: JSON.stringify({ shippingAddress: ADDRESS }),
  });
  assert(secondOrder.response.status === 201, "a second cash order succeeds");

  const history = await orders(cashCookies);
  assert(history.response.status === 200, "cash order history is readable");
  noStore(history.response, "GET /api/orders");
  assert(history.body.orders.length === 2, "the history contains both cash orders");
  assert(
    Date.parse(history.body.orders[0].createdAt) >=
      Date.parse(history.body.orders[1].createdAt),
    "orders are returned newest first",
  );
  assert(
    history.body.orders.some(
      (order) => order._id === firstOrder.body.order._id,
    ) &&
      history.body.orders.some(
        (order) => order._id === secondOrder.body.order._id,
      ),
    "both created orders are present in the history",
  );

  const repeat = await request("/api/checkout/cash", {
    method: "POST",
    headers: authHeaders(cashCookies),
    body: JSON.stringify({ shippingAddress: ADDRESS }),
  });
  assert(
    repeat.response.status === 409,
    `a sequential cash repeat is rejected (got ${repeat.response.status})`,
  );
  assert(
    repeat.body.code === "cart_changed",
    "a consumed cart is reported as cart_changed",
  );

  const afterRepeat = await orders(cashCookies);
  assert(
    afterRepeat.body.orders.length === 2,
    "a rejected repeat does not create another order",
  );
}

console.log("\nF. Concurrent cash submissions create at most one order");
const concurrentAccount = uniqueAccount();
const concurrentRegistered = await registerAccount(concurrentAccount);
const concurrentCookies = concurrentRegistered.cookies;

{
  await addProduct(concurrentCookies, first._id, "concurrent cash account");

  const [left, right] = await Promise.all([
    request("/api/checkout/cash", {
      method: "POST",
      headers: authHeaders(concurrentCookies),
      body: JSON.stringify({ shippingAddress: ADDRESS }),
    }),
    request("/api/checkout/cash", {
      method: "POST",
      headers: authHeaders(concurrentCookies),
      body: JSON.stringify({ shippingAddress: ADDRESS }),
    }),
  ]);
  const statuses = [left.response.status, right.response.status].sort();
  assert(
    statuses[0] === 201 && statuses[1] === 409,
    `concurrent cash submissions are serialised in one process (got ${statuses.join(",")})`,
  );
  const conflict = left.response.status === 409 ? left : right;
  assert(
    conflict.body.code === "checkout_in_progress" ||
      conflict.body.code === "cart_changed",
    `the concurrent cash request is rejected safely (got ${conflict.body.code})`,
  );

  const history = await orders(concurrentCookies);
  assert(history.body.orders.length === 1, "exactly one cash order is created");
  const cleared = await request("/api/cart", { headers: { Cookie: concurrentCookies } });
  assert(lineCount(cleared.body) === 0, "the concurrent order clears the cart once");
}

console.log("\nG. Order ownership and safe responses");
{
  const sessionHistory = await orders(sessionCookies);
  assert(
    sessionHistory.response.status === 200,
    "the session account can read its empty history",
  );
  assert(
    sessionHistory.body.orders.length === 0,
    "the session account does not see another account's orders",
  );

  const cashHistory = await orders(cashCookies);
  assert(
    cashHistory.body.orders.length === 2,
    "the cash account sees only its own orders",
  );
  assert(
    !JSON.stringify(sessionHistory.body).includes(cashHistory.body.orders[0]._id),
    "order ids do not leak across accounts",
  );

  const combined = JSON.stringify({
    session: sessionHistory.body,
    cash: cashHistory.body,
  });
  assert(
    !combined.includes(sessionToken) &&
      !combined.includes(cookieValue(cashRegistered.response, "fc_token")),
    "order responses never contain a session JWT",
  );
  assert(
    !/cast to objectid|axios|authorization|bearer/i.test(combined),
    "order responses never contain upstream internals",
  );
  assert(
    !combined.includes("success_url") && !combined.includes("cancel_url"),
    "order responses never contain Stripe return URLs",
  );
}

console.log("\nH. COD and card checkout share one per-user lock");
const sharedAccount = uniqueAccount();
const sharedRegistered = await registerAccount(sharedAccount);
const sharedCookies = sharedRegistered.cookies;

{
  await addProduct(sharedCookies, first._id, "shared lock account");

  const [cash, card] = await Promise.all([
    request("/api/checkout/cash", {
      method: "POST",
      headers: authHeaders(sharedCookies),
      body: JSON.stringify({ shippingAddress: ADDRESS }),
    }),
    request("/api/checkout/session", {
      method: "POST",
      headers: authHeaders(sharedCookies),
      body: JSON.stringify({ shippingAddress: ADDRESS }),
    }),
  ]);

  const statuses = [cash.response.status, card.response.status].sort();
  const conflict = cash.response.status === 409 ? cash : card;
  assert(
    statuses.includes(409),
    `one payment method is rejected while the other holds the lock (got ${statuses.join(",")})`,
  );
  assert(
    (statuses.includes(201) && card.response.status === 409) ||
      (statuses.includes(200) && cash.response.status === 409),
    `the competing request is rejected with 409 (got ${statuses.join(",")})`,
  );
  assert(
    conflict.body.code === "checkout_in_progress",
    "the competing request reports checkout_in_progress",
  );
}

}

console.log("\nAll checkout and order tests passed.");

function cookieValue(response, name) {
  const entry = (response.headers.getSetCookie?.() ?? []).find((cookie) =>
    cookie.startsWith(`${name}=`),
  );
  return entry ? entry.split(";")[0].slice(name.length + 1) : null;
}
