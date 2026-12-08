import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

/**
 * The project has no DOM/React test harness. These source-contract checks guard
 * the security- and correctness-critical wiring of the orders UI while the HTTP
 * suites cover the BFF and the server-rendered detail page.
 */

const ordersView = readFileSync(
  new URL("../src/components/orders/orders-view.tsx", import.meta.url),
  "utf8",
);
const ordersQueryModule = readFileSync(
  new URL("../src/lib/query/orders.ts", import.meta.url),
  "utf8",
);
const ordersPage = readFileSync(
  new URL(
    "../src/app/(store)/(protected)/allorders/page.tsx",
    import.meta.url,
  ),
  "utf8",
);
const detailPagePath = new URL(
  "../src/app/(store)/(protected)/allorders/[id]/page.tsx",
  import.meta.url,
);
const detailPage = readFileSync(detailPagePath, "utf8");
const detailLoading = readFileSync(
  new URL(
    "../src/app/(store)/(protected)/allorders/[id]/loading.tsx",
    import.meta.url,
  ),
  "utf8",
);
const detailNotFound = readFileSync(
  new URL(
    "../src/app/(store)/(protected)/allorders/[id]/not-found.tsx",
    import.meta.url,
  ),
  "utf8",
);

console.log("\nOrders UI source contracts");

/* -------------------------------------------------------------------------- */
/* Manual refresh is read-only                                                */
/* -------------------------------------------------------------------------- */

assert.equal(
  ordersView.includes("useCreateCashOrder"),
  false,
  "the orders view does not import cash-order creation",
);
assert.equal(
  ordersView.includes("useCreateCheckoutSession"),
  false,
  "the orders view does not import checkout-session creation",
);
assert.equal(
  ordersView.includes("useMutation"),
  false,
  "the orders view does not define a mutation",
);
assert.equal(
  ordersView.includes("refetchOrders()"),
  true,
  "the refresh action refetches orders",
);
assert.equal(
  ordersView.includes("if (verifiedMarker) requests.push(refetchConfirmation())"),
  true,
  "the refresh action refetches confirmation only when a verified marker exists",
);
assert.equal(
  ordersView.includes("Refresh orders"),
  true,
  "the page exposes an explicit refresh action",
);
assert.equal(
  ordersQueryModule.includes("refetchOnWindowFocus: true"),
  true,
  "window-focus refetch remains enabled in the orders query",
);
assert.equal(
  ordersView.includes("/allorders/${order._id}"),
  true,
  "each valid order links to its detail page",
);
assert.equal(
  ordersView.includes("Items subtotal (calculated)") ||
    ordersView.includes("OrderPricingSummary"),
  true,
  "the list uses the shared calculated-subtotal presentation",
);

/* -------------------------------------------------------------------------- */
/* Order pages are private and non-indexable                                  */
/* -------------------------------------------------------------------------- */

assert.match(
  ordersPage,
  /robots:\s*\{\s*index:\s*false/,
  "the order history page is noindex",
);
assert.match(
  detailPage,
  /robots:\s*\{\s*index:\s*false/,
  "the order detail page is noindex",
);
assert.equal(
  detailPage.includes('export const dynamic = "force-dynamic"'),
  true,
  "the order detail page is rendered dynamically",
);

/* -------------------------------------------------------------------------- */
/* Detail page ownership and error handling                                   */
/* -------------------------------------------------------------------------- */

assert.equal(
  detailPage.includes("isOrderId(id)"),
  true,
  "the detail page validates the URL id as an ObjectId",
);
assert.equal(
  detailPage.includes("getSessionOrders(session.token, session.user.id)"),
  true,
  "the detail page reads the session-scoped order list",
);
assert.equal(
  detailPage.includes("findOwnedOrder(orders, id, session.user.id)"),
  true,
  "the detail page re-checks ownership before rendering",
);
assert.equal(
  detailPage.includes("notFound()"),
  true,
  "malformed/missing/unowned ids map to notFound",
);
assert.equal(
  detailPage.includes("OrderLoadError"),
  true,
  "an order-list read failure has a separate retryable error state",
);
assert.equal(
  detailPage.includes('href={`/allorders/${encodeURIComponent(orderId)}`}'),
  true,
  "the error state offers a full-navigation retry",
);
assert.equal(
  detailPage.includes("getOrdersUpstream"),
  false,
  "the detail page never calls the upstream order list helper directly",
);
assert.equal(
  detailPage.includes("/v1/orders/"),
  false,
  "the detail page never calls an upstream order-detail path",
);
assert.equal(
  detailPage.includes("/api/orders/"),
  false,
  "the detail page never calls a browser-facing order-detail API",
);

assert.equal(
  detailLoading.includes("Skeleton"),
  true,
  "the detail route has a loading state",
);
assert.equal(
  detailNotFound.includes("Order not found"),
  true,
  "the detail route has a dedicated not-found state",
);

assert.equal(
  existsSync(
    new URL("../src/app/api/orders/[id]", import.meta.url),
  ),
  false,
  "no browser-facing order-detail BFF route exists",
);

console.log("\nAll orders UI source-contract checks passed.");
