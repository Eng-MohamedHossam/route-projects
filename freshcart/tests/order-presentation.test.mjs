import assert from "node:assert/strict";

import {
  buildOrderPricing,
  deliveryStatusLabel,
  findOwnedOrder,
  formatOrderDate,
  getOrderOwnerId,
  isOrderId,
  isOrderOwnedBy,
  orderItemCount,
  paymentMethodLabel,
  paymentStatusLabel,
  presentOrderItems,
  safeProductImage,
} from "./.tmp/presentation.js";

console.log("\nOrder presentation helpers");

const ORDER_ID = "a".repeat(24);
const PRODUCT_ID = "b".repeat(24);
const OTHER_PRODUCT_ID = "c".repeat(24);
const OWNER_ID = "user-1";

/* -------------------------------------------------------------------------- */
/* Ids and ownership                                                          */
/* -------------------------------------------------------------------------- */

assert.equal(isOrderId(ORDER_ID), true, "a 24-character hex id is valid");
assert.equal(isOrderId(ORDER_ID.toUpperCase()), true, "hex ids are case-insensitive");
assert.equal(isOrderId("abc"), false, "a short id is invalid");
assert.equal(isOrderId(`${"a".repeat(23)}z`), false, "a non-hex id is invalid");
assert.equal(isOrderId(null), false, "a null id is invalid");
assert.equal(isOrderId(42), false, "a numeric id is invalid");

const order = {
  _id: ORDER_ID,
  user: { _id: OWNER_ID },
  paymentMethodType: "cash",
  isPaid: false,
  isDelivered: true,
  taxPrice: 20,
  shippingPrice: 100,
  totalOrderPrice: 250,
  createdAt: "2026-01-02T10:00:00.000Z",
  cartItems: [
    {
      _id: "item-1",
      count: 2,
      price: 50,
      product: {
        _id: PRODUCT_ID,
        title: "Olive oil",
        imageCover: "https://ecommerce.routemisr.com/images/olive.jpg",
      },
    },
    {
      _id: "item-2",
      count: 1,
      price: 30,
      product: {
        _id: OTHER_PRODUCT_ID,
        title: "Sourdough",
        imageCover: "https://unconfigured.example/images/bread.jpg",
      },
    },
  ],
};

assert.equal(getOrderOwnerId(order), OWNER_ID, "the owner id is read from user._id");
assert.equal(
  getOrderOwnerId({ user: OWNER_ID }),
  OWNER_ID,
  "a string owner id is supported",
);
assert.equal(getOrderOwnerId({ user: null }), null, "a missing owner is null");
assert.equal(isOrderOwnedBy(order, OWNER_ID), true, "the owner matches");
assert.equal(isOrderOwnedBy(order, "user-2"), false, "another user does not match");

assert.equal(
  findOwnedOrder([order], ORDER_ID, OWNER_ID)?._id,
  ORDER_ID,
  "an owned order is found",
);
assert.equal(
  findOwnedOrder([order], ORDER_ID, "user-2"),
  null,
  "another user's order is not found",
);
assert.equal(
  findOwnedOrder([order], "not-an-object-id", OWNER_ID),
  null,
  "a malformed id is not found",
);
assert.equal(
  findOwnedOrder([order], "d".repeat(24), OWNER_ID),
  null,
  "a missing id is not found",
);

/* -------------------------------------------------------------------------- */
/* Line items and images                                                      */
/* -------------------------------------------------------------------------- */

const lines = presentOrderItems(order);
assert.equal(lines.length, 2, "both lines are presented");
assert.equal(lines[0].title, "Olive oil");
assert.equal(lines[0].quantity, 2);
assert.equal(lines[0].unitPrice, 50);
assert.equal(lines[0].lineTotal, 100, "line totals use quantity × unit price");
assert.equal(
  lines[0].productHref,
  `/products/${PRODUCT_ID}`,
  "valid product ids produce product links",
);
assert.equal(
  lines[1].productHref,
  `/products/${OTHER_PRODUCT_ID}`,
  "a second valid product id also links",
);
assert.equal(
  lines[0].image,
  "https://ecommerce.routemisr.com/images/olive.jpg",
  "the configured image host is allowed",
);
assert.equal(
  lines[1].image,
  null,
  "an unconfigured image host falls back to the placeholder",
);
assert.equal(orderItemCount(order), 3, "the item count sums quantities");

const partial = presentOrderItems({
  cartItems: [
    { count: 2, product: { _id: PRODUCT_ID, title: "No price" } },
    { count: 0, price: 10, product: { _id: "bad-id", title: "Bad count" } },
    { count: 1, price: 10, product: null },
  ],
});
assert.equal(partial[0].unitPrice, null, "a missing unit price stays unknown");
assert.equal(partial[0].lineTotal, null, "a missing price produces no line total");
assert.equal(partial[1].quantity, 0, "a non-positive count is rejected");
assert.equal(partial[1].lineTotal, null, "an invalid count produces no line total");
assert.equal(partial[2].title, "Product", "a missing product title has a safe fallback");
assert.equal(partial[2].productHref, null, "an invalid product id is not linked");

assert.equal(
  safeProductImage("/images/local.jpg"),
  "/images/local.jpg",
  "local absolute paths are allowed",
);
assert.equal(safeProductImage("//evil.example/x.jpg"), null, "protocol-relative URLs are rejected");
assert.equal(safeProductImage("http://ecommerce.routemisr.com/x.jpg"), null, "non-HTTPS URLs are rejected");
assert.equal(safeProductImage("javascript:alert(1)"), null, "javascript URLs are rejected");
assert.equal(safeProductImage(""), null, "empty image values are rejected");

/* -------------------------------------------------------------------------- */
/* Pricing and reconciliation                                                 */
/* -------------------------------------------------------------------------- */

const pricing = buildOrderPricing(order);
assert.equal(pricing.itemCount, 3);
assert.equal(pricing.subtotal, 130, "the calculated subtotal is derived from lines");
assert.equal(pricing.tax, 20);
assert.equal(pricing.shipping, 100);
assert.equal(pricing.total, 250);
assert.equal(pricing.componentsKnown, true, "all pricing components are known");
assert.equal(
  pricing.reconciled,
  true,
  "the calculated components match the store total",
);

const inconsistent = buildOrderPricing({ ...order, totalOrderPrice: 999 });
assert.equal(inconsistent.componentsKnown, true);
assert.equal(
  inconsistent.reconciled,
  false,
  "an inconsistent store total is reported, not hidden",
);

const missingPrice = buildOrderPricing({
  ...order,
  cartItems: [{ count: 1, product: { _id: PRODUCT_ID, title: "Unknown price" } }],
});
assert.equal(missingPrice.subtotal, null, "the subtotal is null when a line has no price");
assert.equal(missingPrice.componentsKnown, false);
assert.equal(
  missingPrice.reconciled,
  false,
  "reconciliation requires every component",
);

const missingServerTotal = buildOrderPricing({ ...order, totalOrderPrice: undefined });
assert.equal(missingServerTotal.total, null, "a missing store total is not invented");
assert.equal(missingServerTotal.reconciled, false);

const noLines = buildOrderPricing({ ...order, cartItems: [] });
assert.equal(noLines.subtotal, null, "an order with no lines has no calculated subtotal");
assert.equal(noLines.itemCount, 0);

/* -------------------------------------------------------------------------- */
/* Status labels and dates                                                    */
/* -------------------------------------------------------------------------- */

assert.equal(paymentMethodLabel({ paymentMethodType: "card" }), "Card");
assert.equal(paymentMethodLabel({ paymentMethodType: "cash" }), "Cash on delivery");
assert.equal(
  paymentMethodLabel({ paymentMethodType: "other" }),
  "Payment method unavailable",
);

assert.equal(
  paymentStatusLabel({ paymentMethodType: "card", isPaid: true }),
  "Paid",
);
assert.equal(
  paymentStatusLabel({ paymentMethodType: "card", isPaid: false }),
  "Payment pending",
);
assert.equal(
  paymentStatusLabel({ paymentMethodType: "cash", isPaid: false }),
  "Pay on delivery",
  "cash orders are not labelled as paid",
);
assert.equal(
  paymentStatusLabel({ paymentMethodType: "cash", isPaid: true }),
  "Pay on delivery",
  "cash status never becomes Paid",
);
assert.equal(
  paymentStatusLabel({ paymentMethodType: "card" }),
  "Payment status unavailable",
);
assert.equal(
  paymentStatusLabel({ paymentMethodType: "other", isPaid: true }),
  "Payment status unavailable",
);

assert.equal(deliveryStatusLabel({ isDelivered: true }), "Delivered");
assert.equal(deliveryStatusLabel({ isDelivered: false }), "Not delivered");
assert.equal(
  deliveryStatusLabel({}),
  "Delivery status unavailable",
);

assert.notEqual(formatOrderDate(order.createdAt), "Date unavailable");
assert.equal(formatOrderDate("not-a-date"), "Date unavailable");
assert.equal(formatOrderDate(undefined), "Date unavailable");

console.log("\nAll order presentation tests passed.");
