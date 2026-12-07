import {
  ORIGIN,
  assert,
  jsonHeaders,
  registerAccount,
  request,
  uniqueAccount,
  waitForServer,
} from "./lib.mjs";

await waitForServer();

function cookieValue(response, name) {
  const entry = (response.headers.getSetCookie?.() ?? []).find((cookie) =>
    cookie.startsWith(`${name}=`),
  );
  return entry ? entry.split(";")[0].slice(name.length + 1) : null;
}

function noStore(response, label) {
  assert(
    /no-store/i.test(response.headers.get("cache-control") ?? ""),
    `${label} is not publicly cacheable`,
  );
}

function cartLine(cart, productId) {
  return cart.body.data.products.find(
    (line) => line.product?._id === productId || line.product?.id === productId,
  );
}

function authHeaders(cookie, extra = {}) {
  return jsonHeaders({ Cookie: cookie, ...extra });
}

console.log("\nA. Cart and wishlist require a verified session");
{
  const productId = "6428c320dc1175abc65ca008";

  const cart = await request("/api/cart");
  assert(cart.response.status === 401, `unauthenticated GET /api/cart returns 401 (got ${cart.response.status})`);
  noStore(cart.response, "unauthenticated GET /api/cart");

  const add = await request("/api/cart", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({ productId }),
  });
  assert(add.response.status === 401, `unauthenticated POST /api/cart returns 401 (got ${add.response.status})`);

  const update = await request(`/api/cart/${productId}`, {
    method: "PUT",
    headers: jsonHeaders(),
    body: JSON.stringify({ count: 1 }),
  });
  assert(update.response.status === 401, `unauthenticated PUT /api/cart/:id returns 401 (got ${update.response.status})`);

  const wishlist = await request("/api/wishlist");
  assert(wishlist.response.status === 401, `unauthenticated GET /api/wishlist returns 401 (got ${wishlist.response.status})`);

  const wishlistAdd = await request("/api/wishlist", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({ productId }),
  });
  assert(wishlistAdd.response.status === 401, "unauthenticated POST /api/wishlist returns 401");

  const wishlistRemove = await request(`/api/wishlist/${productId}`, {
    method: "DELETE",
    headers: jsonHeaders(),
  });
  assert(wishlistRemove.response.status === 401, "unauthenticated DELETE /api/wishlist/:id returns 401");

  const invalidSession = await request("/api/cart", {
    headers: { Cookie: "fc_token=not-a-real-token" },
  });
  assert(invalidSession.response.status === 401, "an invalid session cannot read the cart");
  assert(
    !JSON.stringify(invalidSession.body).toLowerCase().includes("cast to objectid"),
    "invalid sessions do not expose upstream internals",
  );
}

console.log("\nB. Accounts and real product fixtures");
const account = uniqueAccount();
const registered = await registerAccount(account);
const cookies = registered.cookies;
const token = cookieValue(registered.response, "fc_token");
assert(Boolean(cookies), "the cart test account is signed in");
assert(Boolean(token), "the signed-in account has a session token");

const secondAccount = uniqueAccount();
const secondRegistered = await registerAccount(secondAccount);
const secondCookies = secondRegistered.cookies;
assert(Boolean(secondCookies), "a second isolated account is signed in");

const catalogue = await request("/api/products?limit=50");
assert(catalogue.response.ok, "catalogue is available for cart fixtures");
const products = catalogue.body.data.filter(
  (product) =>
    Number.isInteger(product.quantity) && product.quantity >= 3,
);
assert(products.length >= 2, "at least two in-stock products are available");

const first = products[0];
const second = products[1];
const stock = first.quantity;
const firstPrice = first.price;
const secondPrice = second.price;
assert(
  Number.isInteger(stock) && stock >= 2,
  `the first fixture has usable stock (${stock})`,
);

console.log("\nC. CSRF and request validation");
{
  const evil = await request("/api/cart", {
    method: "POST",
    headers: jsonHeaders({
      Cookie: cookies,
      Origin: "https://evil.example",
    }),
    body: JSON.stringify({ productId: first._id }),
  });
  assert(evil.response.status === 403, `cross-origin cart mutations are blocked (got ${evil.response.status})`);

  const evilWishlist = await request(`/api/wishlist/${first._id}`, {
    method: "DELETE",
    headers: jsonHeaders({
      Cookie: cookies,
      Origin: "https://evil.example",
    }),
  });
  assert(evilWishlist.response.status === 403, "cross-origin wishlist mutations are blocked");

  const missingId = await request("/api/cart", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify({}),
  });
  assert(missingId.response.status === 400, "a missing product id returns 400");
  assert(missingId.body.code === "validation_error", "a missing product id is a validation error");

  const malformedId = await request("/api/cart", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify({ productId: "not-an-object-id" }),
  });
  assert(malformedId.response.status === 400, "a malformed product id returns 400, not an upstream 500");
  assert(
    !JSON.stringify(malformedId.body).toLowerCase().includes("cast to objectid"),
    "malformed ids never expose upstream CastError text",
  );

  for (const count of [0, -1, 1.5, "3", null]) {
    const invalid = await request(`/api/cart/${first._id}`, {
      method: "PUT",
      headers: authHeaders(cookies),
      body: JSON.stringify({ count }),
    });
    assert(
      invalid.response.status === 400,
      `count ${JSON.stringify(count)} is rejected with 400 (got ${invalid.response.status})`,
    );
  }

  const nonJson = await request("/api/cart", {
    method: "POST",
    headers: {
      Origin: ORIGIN,
      Cookie: cookies,
      "Content-Type": "text/plain",
    },
    body: "productId=1",
  });
  assert(nonJson.response.status === 415, "non-JSON bodies are rejected with 415");

  const badJson = await request("/api/cart", {
    method: "POST",
    headers: {
      Origin: ORIGIN,
      Cookie: cookies,
      "Content-Type": "application/json",
    },
    body: "{",
  });
  assert(badJson.response.status === 400, "invalid JSON is rejected with 400");

  const unknownId = "0123456789abcdef01234567";
  const unknownAdd = await request("/api/cart", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify({ productId: unknownId }),
  });
  assert(unknownAdd.response.status === 404, `an unknown product is not added (got ${unknownAdd.response.status})`);

  const unknownUpdate = await request(`/api/cart/${unknownId}`, {
    method: "PUT",
    headers: authHeaders(cookies),
    body: JSON.stringify({ count: 1 }),
  });
  assert(
    unknownUpdate.response.status === 409,
    `an unknown product cannot be updated (got ${unknownUpdate.response.status})`,
  );
  assert(
    /no longer available/i.test(unknownUpdate.body.message ?? ""),
    "unknown update returns a safe stock message",
  );

  const unknownWishlist = await request("/api/wishlist", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify({ productId: "not-an-object-id" }),
  });
  assert(unknownWishlist.response.status === 400, "malformed wishlist ids are rejected before upstream");
}

console.log("\nD. Empty cart and cart lifecycle");
{
  const empty = await request("/api/cart", { headers: { Cookie: cookies } });
  assert(empty.response.status === 200, "the new account reads an empty cart");
  noStore(empty.response, "empty cart GET");
  assert(empty.body.numOfCartItems === 0, "the empty cart has zero distinct items");
  assert(empty.body.cartId === null, "the empty cart has no cart id");
  assert(empty.body.data.products.length === 0, "the empty cart has no lines");
  assert(empty.body.data.totalCartPrice === 0, "the empty cart total is zero");

  const added = await request("/api/cart", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify({ productId: first._id }),
  });
  assert(added.response.status === 200, "a product is added to the cart");
  noStore(added.response, "cart POST");
  assert(added.body.numOfCartItems === 1, "the cart has one distinct line");
  assert(cartLine(added, first._id)?.count === 1, "the new line starts at quantity 1");
  assert(
    added.body.data.totalCartPrice === firstPrice,
    "the cart total equals the unit price for one item",
  );

  const duplicate = await request("/api/cart", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify({ productId: first._id }),
  });
  assert(duplicate.response.status === 200, "duplicate add succeeds");
  assert(duplicate.body.numOfCartItems === 1, "duplicate adds do not create a second line");
  assert(cartLine(duplicate, first._id)?.count === 2, "duplicate adds increment the existing line");

  const secondAdd = await request("/api/cart", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify({ productId: second._id }),
  });
  assert(secondAdd.response.status === 200, "a second product is added");
  assert(secondAdd.body.numOfCartItems === 2, "the cart has two distinct lines");
  assert(
    secondAdd.body.data.totalCartPrice === firstPrice * 2 + secondPrice,
    "the cart total sums unit price by quantity",
  );

  const updated = await request(`/api/cart/${first._id}`, {
    method: "PUT",
    headers: authHeaders(cookies),
    body: JSON.stringify({ count: 3 }),
  });
  assert(updated.response.status === 200, "quantity update succeeds");
  noStore(updated.response, "cart PUT");
  assert(cartLine(updated, first._id)?.count === 3, "quantity update changes the line");
  assert(
    updated.body.data.totalCartPrice === firstPrice * 3 + secondPrice,
    "the total follows the updated quantity",
  );

  const removed = await request(`/api/cart/${first._id}`, {
    method: "DELETE",
    headers: authHeaders(cookies),
  });
  assert(removed.response.status === 200, "cart item removal succeeds");
  assert(!cartLine(removed, first._id), "the removed line is gone");
  assert(removed.body.numOfCartItems === 1, "one line remains after removal");

  const removeAgain = await request(`/api/cart/${first._id}`, {
    method: "DELETE",
    headers: authHeaders(cookies),
  });
  assert(removeAgain.response.status === 200, "removing a missing line is safe");
  assert(removeAgain.body.numOfCartItems === 1, "removing a missing line does not change the cart");

  const cleared = await request("/api/cart", {
    method: "DELETE",
    headers: authHeaders(cookies),
  });
  assert(cleared.response.status === 200, "clear cart succeeds");
  noStore(cleared.response, "cart DELETE");
  assert(cleared.body.numOfCartItems === 0, "clear cart leaves no lines");
  assert(cleared.body.data.totalCartPrice === 0, "clear cart resets the total");

  const clearedAgain = await request("/api/cart", {
    method: "DELETE",
    headers: authHeaders(cookies),
  });
  assert(clearedAgain.response.status === 200, "clearing an empty cart is idempotent");
}

console.log("\nE. Server-side stock enforcement");
{
  const added = await request("/api/cart", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify({ productId: first._id }),
  });
  assert(added.response.status === 200, "stock test starts with one unit");

  const atStock = await request(`/api/cart/${first._id}`, {
    method: "PUT",
    headers: authHeaders(cookies),
    body: JSON.stringify({ count: stock }),
  });
  assert(atStock.response.status === 200, "setting the line to available stock succeeds");
  assert(cartLine(atStock, first._id)?.count === stock, "the line reaches available stock");

  const rejectedAtStock = await request("/api/cart", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify({ productId: first._id }),
  });
  assert(rejectedAtStock.response.status === 409, "adding at the stock limit returns 409");
  assert(
    /maximum available/i.test(rejectedAtStock.body.message ?? ""),
    "the stock-limit error explains the maximum",
  );

  const stillAtStock = await request("/api/cart", { headers: { Cookie: cookies } });
  assert(
    cartLine(stillAtStock, first._id)?.count === stock,
    "a rejected add did not reach the upstream mutation",
  );

  const belowStock = await request(`/api/cart/${first._id}`, {
    method: "PUT",
    headers: authHeaders(cookies),
    body: JSON.stringify({ count: stock - 1 }),
  });
  assert(belowStock.response.status === 200, "reducing one unit below stock succeeds");

  const addLast = await request("/api/cart", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify({ productId: first._id }),
  });
  assert(addLast.response.status === 200, "adding the last available unit succeeds");
  assert(cartLine(addLast, first._id)?.count === stock, "the last unit reaches stock");

  const rejectedOverStock = await request(`/api/cart/${first._id}`, {
    method: "PUT",
    headers: authHeaders(cookies),
    body: JSON.stringify({ count: stock + 1 }),
  });
  assert(rejectedOverStock.response.status === 409, "a quantity above stock returns 409");
  assert(
    rejectedOverStock.body.message ===
      `Only ${stock} units left in stock.`,
    "the quantity error reports the real available stock",
  );

  const unchanged = await request("/api/cart", { headers: { Cookie: cookies } });
  assert(
    cartLine(unchanged, first._id)?.count === stock,
    "a rejected quantity update did not reach the upstream mutation",
  );

  const removeAtLimit = await request(`/api/cart/${first._id}`, {
    method: "DELETE",
    headers: authHeaders(cookies),
  });
  assert(removeAtLimit.response.status === 200, "removal still works at the stock limit");

  const clear = await request("/api/cart", {
    method: "DELETE",
    headers: authHeaders(cookies),
  });
  assert(clear.response.status === 200, "clear cart still works after stock rejection");
}

console.log("\nF. Wishlist lifecycle and mutation shape");
{
  const empty = await request("/api/wishlist", { headers: { Cookie: cookies } });
  assert(empty.response.status === 200, "the new account reads an empty wishlist");
  noStore(empty.response, "empty wishlist GET");
  assert(empty.body.count === 0, "the empty wishlist count is zero");
  assert(empty.body.data.length === 0, "the empty wishlist has no products");

  const added = await request("/api/wishlist", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify({ productId: first._id }),
  });
  assert(added.response.status === 200, "a product is added to the wishlist");
  noStore(added.response, "wishlist POST");
  assert(Array.isArray(added.body.data), "wishlist mutations return an array");
  assert(
    added.body.data.every((id) => typeof id === "string"),
    "wishlist mutation data is a product-id array",
  );
  assert(added.body.data.includes(first._id), "the new wishlist id is present");
  assert(!("count" in added.body), "wishlist mutations omit count");

  const listed = await request("/api/wishlist", { headers: { Cookie: cookies } });
  assert(listed.body.count === 1, "the wishlist count is one");
  assert(
    listed.body.data.some((product) => product._id === first._id),
    "the wishlist GET returns full product objects",
  );

  const duplicate = await request("/api/wishlist", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify({ productId: first._id }),
  });
  assert(duplicate.response.status === 200, "duplicate wishlist adds are idempotent");
  assert(duplicate.body.data.length === 1, "duplicate adds do not duplicate the id");

  const secondAdd = await request("/api/wishlist", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify({ productId: second._id }),
  });
  assert(secondAdd.response.status === 200, "a second wishlist product is added");
  assert(secondAdd.body.data.length === 2, "the wishlist id list has two entries");

  const removed = await request(`/api/wishlist/${first._id}`, {
    method: "DELETE",
    headers: authHeaders(cookies),
  });
  assert(removed.response.status === 200, "wishlist removal succeeds");
  noStore(removed.response, "wishlist DELETE");
  assert(!removed.body.data.includes(first._id), "the removed id is gone");
  assert(removed.body.data.includes(second._id), "the other id remains");

  const listedAgain = await request("/api/wishlist", { headers: { Cookie: cookies } });
  assert(listedAgain.body.count === 1, "the wishlist count reflects removal");
  assert(
    !listedAgain.body.data.some((product) => product._id === first._id),
    "the removed product is gone from the full wishlist",
  );

  const removeAgain = await request(`/api/wishlist/${first._id}`, {
    method: "DELETE",
    headers: authHeaders(cookies),
  });
  assert(removeAgain.response.status === 200, "removing a missing wishlist item is safe");

  const cleanup = await request(`/api/wishlist/${second._id}`, {
    method: "DELETE",
    headers: authHeaders(cookies),
  });
  assert(cleanup.response.status === 200, "wishlist cleanup succeeds");
  assert(cleanup.body.data.length === 0, "the wishlist is empty again");
}

console.log("\nG. Cross-account isolation");
{
  const addCart = await request("/api/cart", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify({ productId: first._id }),
  });
  assert(addCart.response.status === 200, "the first account adds a cart item");

  const addWishlist = await request("/api/wishlist", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify({ productId: first._id }),
  });
  assert(addWishlist.response.status === 200, "the first account adds a wishlist item");

  const otherCart = await request("/api/cart", {
    headers: { Cookie: secondCookies },
  });
  const otherWishlist = await request("/api/wishlist", {
    headers: { Cookie: secondCookies },
  });

  assert(
    otherCart.body.data.products.length === 0,
    "a second account cannot see the first account's cart",
  );
  assert(
    otherWishlist.body.data.length === 0,
    "a second account cannot see the first account's wishlist",
  );

  await request("/api/cart", {
    method: "DELETE",
    headers: authHeaders(cookies),
  });
  await request(`/api/wishlist/${first._id}`, {
    method: "DELETE",
    headers: authHeaders(cookies),
  });
}

console.log("\nH. No token or upstream internals leak through the BFF");
{
  const cart = await request("/api/cart", { headers: { Cookie: cookies } });
  const wishlist = await request("/api/wishlist", { headers: { Cookie: cookies } });
  const combined = JSON.stringify({ cart: cart.body, wishlist: wishlist.body });

  assert(!combined.includes(token), "cart/wishlist responses never contain the session JWT");
  assert(
    !/cast to objectid|axios|authorization|bearer/i.test(combined),
    "cart/wishlist responses never contain upstream internals",
  );
  assert(
    cart.response.headers
      .getSetCookie()
      .every((cookie) => !cookie.startsWith("fc_token=")),
    "cart responses do not reset the token cookie",
  );
}

console.log("\nAll cart and wishlist tests passed.");
