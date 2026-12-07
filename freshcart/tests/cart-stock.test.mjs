import assert from "node:assert/strict";

import {
  checkAddToCart,
  checkQuantityChange,
  readAvailableStock,
} from "./.tmp/stock.js";

console.log("\nCart stock rules");

function product(quantity) {
  return { quantity };
}

assert.equal(readAvailableStock(product(0)), 0);
assert.equal(readAvailableStock(product(12)), 12);
assert.equal(readAvailableStock(null), null);
for (const quantity of [undefined, null, "5", -1, 1.5, Number.NaN, Infinity]) {
  assert.equal(
    readAvailableStock({ quantity }),
    null,
    `readAvailableStock rejects ${String(quantity)}`,
  );
}

assert.deepEqual(checkAddToCart(null, 0), {
  ok: false,
  reason: "product_missing",
});
assert.deepEqual(checkAddToCart(product(0), 0), {
  ok: false,
  reason: "out_of_stock",
  available: 0,
});
assert.deepEqual(checkAddToCart(product(1), 0), { ok: true, available: 1 });
assert.deepEqual(checkAddToCart(product(1), 1), {
  ok: false,
  reason: "insufficient_stock",
  available: 1,
});
assert.deepEqual(checkAddToCart(product(5), 4), { ok: true, available: 5 });
assert.deepEqual(checkAddToCart(product(5), 5), {
  ok: false,
  reason: "insufficient_stock",
  available: 5,
});

for (const quantity of [undefined, -1, 1.5, Number.NaN, Infinity]) {
  assert.deepEqual(
    checkAddToCart({ quantity }, 0),
    { ok: false, reason: "stock_unavailable" },
    `add rejects invalid stock ${String(quantity)}`,
  );
}

for (const existingCount of [-1, 1.5, Number.NaN, Infinity]) {
  assert.deepEqual(
    checkAddToCart(product(5), existingCount),
    { ok: false, reason: "stock_unavailable", available: 5 },
    `add rejects invalid existing count ${String(existingCount)}`,
  );
}

assert.deepEqual(checkQuantityChange(null, 1), {
  ok: false,
  reason: "product_missing",
});
assert.deepEqual(checkQuantityChange(product(0), 1), {
  ok: false,
  reason: "out_of_stock",
  available: 0,
});
assert.deepEqual(checkQuantityChange(product(5), 5), {
  ok: true,
  available: 5,
});
assert.deepEqual(checkQuantityChange(product(5), 6), {
  ok: false,
  reason: "insufficient_stock",
  available: 5,
  requested: 6,
});
for (const count of [0, -1, 1.5, Number.NaN, Infinity]) {
  assert.deepEqual(
    checkQuantityChange(product(5), count),
    {
      ok: false,
      reason: "invalid_count",
      available: 5,
      requested: count,
    },
    `update rejects invalid count ${String(count)}`,
  );
}
for (const quantity of [undefined, -1, 1.5, Number.NaN, Infinity]) {
  assert.deepEqual(
    checkQuantityChange({ quantity }, 1),
    { ok: false, reason: "stock_unavailable" },
    `update rejects invalid stock ${String(quantity)}`,
  );
}

console.log("All cart stock rule tests passed.");
