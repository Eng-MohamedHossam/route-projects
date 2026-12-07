import {
  BASE,
  assert,
  registerAccount,
  uniqueAccount,
  waitForServer,
} from "./lib.mjs";

/**
 * Synthetic order-detail suite. It runs against the mock upstream so the order
 * list is fully controlled, including another user's order and upstream
 * failures. No real order or payment is created.
 */

const MOCK = process.env.MOCK_URL;
assert(typeof MOCK === "string" && MOCK.length > 0, "MOCK_URL is configured");

const ORDER_ID = "d".repeat(24);
const CARD_ORDER_ID = "e".repeat(24);
const MISSING_ID = "f".repeat(24);
const MALFORMED_ID = "not-an-object-id";

const PRODUCT_ONE = "1".repeat(24);
const PRODUCT_TWO = "2".repeat(24);

async function mockRequest(path, init) {
  const response = await fetch(`${MOCK}${path}`, init);
  const body = await response.json().catch(() => null);
  return { response, body };
}

async function setOrders(userId, orders) {
  const { response } = await mockRequest("/__mock/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userId, orders }),
  });
  assert(response.status === 200, "synthetic orders can be installed");
}

async function configure(config) {
  const { response } = await mockRequest("/__mock/config", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(config),
  });
  assert(response.status === 200, "synthetic configuration is accepted");
}

async function mockStats() {
  const { response, body } = await mockRequest("/__mock/stats");
  assert(response.status === 200, "synthetic stats are readable");
  return body;
}

function cookieValue(response, name) {
  const entry = (response.headers.getSetCookie?.() ?? []).find((cookie) =>
    cookie.startsWith(`${name}=`),
  );
  return entry ? entry.split(";")[0].slice(name.length + 1) : null;
}

async function readPage(path, cookies) {
  const response = await fetch(`${BASE}${path}`, {
    headers: cookies ? { Cookie: cookies } : undefined,
    redirect: "manual",
  });
  const html = await response.text();
  return { response, html };
}

function assertNoSecrets(html, token, label) {
  assert(!html.includes(token), `${label} never exposes the session JWT`);
  assert(
    !/cast to objectid|axios|authorization|bearer/i.test(html),
    `${label} never exposes upstream internals`,
  );
}

await waitForServer();

await mockRequest("/__mock/reset", { method: "POST" });

const account = await registerAccount(uniqueAccount());
const other = await registerAccount(uniqueAccount());
const token = cookieValue(account.response, "fc_token");
assert(Boolean(token), "the order owner has a session token");

await setOrders(account.id, [
  {
    id: ORDER_ID,
    ageMs: 60_000,
    paymentMethodType: "cash",
    isPaid: false,
    isDelivered: true,
    items: [
      {
        productId: PRODUCT_ONE,
        title: "Olive oil",
        count: 2,
        price: 50,
        imageCover: "https://ecommerce.routemisr.com/images/olive.jpg",
      },
      {
        productId: PRODUCT_TWO,
        title: "Sourdough",
        count: 1,
        price: 30,
        imageCover: "",
      },
    ],
    taxPrice: 20,
    shippingPrice: 100,
    totalOrderPrice: 250,
    shippingAddress: {
      name: "FreshCart Test User",
      details: "12 Checkout Street",
      city: "Cairo",
      phone: "01012345678",
    },
  },
  {
    id: CARD_ORDER_ID,
    ageMs: 30_000,
    paymentMethodType: "card",
    isPaid: true,
    isDelivered: false,
    items: [
      {
        productId: PRODUCT_ONE,
        title: "Olive oil",
        count: 1,
        price: 50,
        imageCover: "",
      },
    ],
    taxPrice: 20,
    shippingPrice: 100,
    // Deliberately inconsistent to exercise the reconciliation warning.
    totalOrderPrice: 999,
  },
]);

console.log("\nA. The signed-in owner can deep-link to their own order");
{
  const { response, html } = await readPage(`/allorders/${ORDER_ID}`, account.cookies);

  assert(response.status === 200, `own order renders (got ${response.status})`);
  assert(html.includes(ORDER_ID), "the order reference is rendered");
  assert(html.includes("Olive oil"), "the first product title is rendered");
  assert(html.includes("Sourdough"), "the second product title is rendered");
  assert(html.includes("Cash on delivery"), "the payment method is shown");
  assert(html.includes("Pay on delivery"), "the payment status is shown separately");
  assert(html.includes("Delivered"), "the delivery status is shown");
  assert(html.includes("Items subtotal (calculated)"), "the subtotal is labelled calculated");
  assert(html.includes("130"), "the calculated subtotal is present");
  assert(html.includes("250"), "the authoritative order total is present");
  assert(html.includes("Shipping address"), "the shipping address section is present");
  assert(html.includes("12 Checkout Street"), "the shipping street is rendered");
  assert(html.includes(`/products/${PRODUCT_ONE}`), "a valid product id links to the product");
  assert(
    !html.includes("NEXT_HTTP_ERROR_FALLBACK;404"),
    "the owned order never triggers the not-found fallback",
  );
  assert(
    /name="robots"[^>]*noindex/.test(html),
    "the order detail page emits a robots noindex tag",
  );
  assertNoSecrets(html, token, "own order page");
}

console.log("\nA2. Every protected route is noindex");
{
  const protectedPaths = ["/account", "/cart", "/checkout", "/wishlist", "/allorders"];

  for (const path of protectedPaths) {
    const page = await readPage(path, account.cookies);
    assert(
      page.response.status === 200,
      `${path} renders for the signed-in owner (got ${page.response.status})`,
    );
    assert(
      /name="robots"[^>]*noindex/.test(page.html),
      `${path} emits a robots noindex tag`,
    );
    assert(
      /name="robots"[^>]*nofollow/.test(page.html),
      `${path} emits a robots nofollow tag`,
    );
    assertNoSecrets(page.html, token, path);
  }

  const detail = await readPage(`/allorders/${ORDER_ID}`, account.cookies);
  assert(
    /name="robots"[^>]*noindex/.test(detail.html),
    "the order detail page keeps its noindex tag",
  );
}

console.log("\nB. Card orders show method and paid status separately");
{
  const { response, html } = await readPage(
    `/allorders/${CARD_ORDER_ID}`,
    account.cookies,
  );

  assert(response.status === 200, "the card order renders");
  assert(html.includes("Card"), "the card payment method is shown");
  assert(html.includes("Paid"), "the paid status is shown");
  assert(html.includes("Payment pending") === false, "a paid order is not pending");
  assert(html.includes("Not delivered"), "the delivery status is shown");
  assert(
    html.includes("do not reconcile"),
    "an inconsistent server total produces the reconciliation warning",
  );
  assert(html.includes("999"), "the store total remains visible");
}

console.log("\nC. Another user's order, a missing id, and a malformed id are indistinguishable");
let unownedStatus = null;
{
  const unowned = await readPage(`/allorders/${ORDER_ID}`, other.cookies);
  unownedStatus = unowned.response.status;

  assert(
    unowned.response.status === 404 || unowned.response.status === 200,
    `a cross-account read returns a not-found response (got ${unowned.response.status})`,
  );
  assert(
    unowned.html.includes("NEXT_HTTP_ERROR_FALLBACK;404"),
    "a cross-account read triggers the not-found fallback",
  );
  assert(
    !unowned.html.includes("Olive oil"),
    "a cross-account read never renders the owner's data",
  );
  assertNoSecrets(unowned.html, token, "cross-account page");

  const missing = await readPage(`/allorders/${MISSING_ID}`, other.cookies);
  assert(
    missing.response.status === unownedStatus,
    `a missing id has the same status as an unowned id (${missing.response.status} vs ${unownedStatus})`,
  );
  assert(
    missing.html.includes("NEXT_HTTP_ERROR_FALLBACK;404"),
    "a missing id triggers the not-found fallback",
  );

  const malformed = await readPage(`/allorders/${MALFORMED_ID}`, other.cookies);
  assert(
    malformed.response.status === unownedStatus,
    `a malformed id has the same status as an unowned id (${malformed.response.status} vs ${unownedStatus})`,
  );
  assert(
    malformed.html.includes("NEXT_HTTP_ERROR_FALLBACK;404"),
    "a malformed id triggers the not-found fallback",
  );
}

console.log("\nD. Guests are redirected before any order data is read");
{
  const guest = await readPage(`/allorders/${ORDER_ID}`);
  assert(
    guest.response.status >= 300 && guest.response.status < 400,
    `a guest is redirected (got ${guest.response.status})`,
  );
  const location = guest.response.headers.get("location") ?? "";
  assert(
    location.includes("/login") && location.includes("next="),
    "the guest redirect carries a return path",
  );
}

console.log("\nE. The upstream order-detail endpoint is never called");
{
  const stats = await mockStats();
  assert(
    stats.orderDetailReads === 0,
    `no upstream order-detail read occurred (got ${stats.orderDetailReads})`,
  );
  assert(stats.orderListReads > 0, "the session-scoped order list was used");
}

console.log("\nF. An upstream list failure is a retryable error, not a 404");
{
  await configure({ orderListStatus: 500 });

  const { response, html } = await readPage(
    `/allorders/${ORDER_ID}`,
    account.cookies,
  );

  assert(response.status === 200, `the error state still renders a page (got ${response.status})`);
  assert(
    /couldn't load your order/i.test(html),
    "the upstream failure renders the retryable error state",
  );
  assert(
    !html.includes("Olive oil"),
    "an upstream failure never falls back to order data",
  );
  assert(
    !html.includes("NEXT_HTTP_ERROR_FALLBACK;404"),
    "an upstream read failure is not reported as a missing order",
  );
  assert(html.includes("Try again"), "the error state offers a retry action");

  // The retry link is a full navigation back to the same URL. Restore the
  // upstream, then follow it the way a browser would and prove the retry only
  // repeats the session-scoped order-list read.
  const before = await mockStats();
  await configure({ orderListStatus: 0 });

  const retry = await readPage(`/allorders/${ORDER_ID}`, account.cookies);
  const after = await mockStats();

  assert(retry.response.status === 200, `retry renders the order (got ${retry.response.status})`);
  assert(retry.html.includes("Olive oil"), "the retry re-reads and renders the order");
  assert(
    !retry.html.includes("NEXT_HTTP_ERROR_FALLBACK;404"),
    "a successful retry never resolves as not-found",
  );
  assert(
    after.orderListReads === before.orderListReads + 1,
    "the retry performs exactly one order-list read",
  );
  assert(
    after.orderDetailReads === before.orderDetailReads,
    "the retry never calls the upstream order-detail endpoint",
  );
  assert(
    after.checkoutSessionRequests === before.checkoutSessionRequests,
    "the retry never creates a Stripe Checkout Session",
  );
  assert(
    after.cashOrderRequests === before.cashOrderRequests,
    "the retry never creates a COD order",
  );
}

console.log("\nAll order-detail tests passed.");
