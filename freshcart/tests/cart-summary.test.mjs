import assert from "node:assert/strict";

import {
  cartItemCount,
  cartLineCount,
  cartLineTotal,
} from "./.tmp/summary.js";

console.log("\nCart summary helpers");

const cart = {
  products: [
    { count: 3, price: 149 },
    { count: 1, price: 149 },
  ],
};

assert.equal(cartItemCount(cart), 4);
assert.equal(cartLineCount(cart), 2);
assert.equal(cartLineTotal(cart.products[0]), 447);
assert.equal(cartLineTotal(cart.products[1]), 149);
assert.equal(cartItemCount(null), 0);
assert.equal(cartLineCount(undefined), 0);
assert.equal(cartLineTotal(null), 0);
assert.equal(cartItemCount({ products: [] }), 0);
assert.equal(
  cartItemCount({ products: [{ count: 0, price: 10 }, { count: 2, price: 10 }] }),
  2,
);
assert.equal(
  cartLineTotal({ count: 2, price: 10 }),
  20,
);
assert.equal(
  cartLineTotal({ count: 2.5, price: 10 }),
  0,
);
assert.equal(
  cartLineTotal({ count: 2, price: Number.NaN }),
  0,
);

console.log("All cart summary tests passed.");
