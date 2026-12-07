import { readFileSync } from "node:fs";

import {
  ORIGIN,
  assert,
  jsonHeaders,
  registerAccount,
  request,
  uniqueAccount,
  waitForServer,
} from "./lib.mjs";

/**
 * Synthetic address-book suite.
 *
 * The mock upstream reproduces the two behaviours that drive the BFF design:
 * it accepts any POST body, and it reports success for DELETE ids that do not
 * belong to the caller. The counters prove the BFF rejects non-owned ids before
 * the upstream DELETE, which is the part a live test cannot observe.
 */

const MOCK = process.env.MOCK_URL;
assert(typeof MOCK === "string" && MOCK.length > 0, "MOCK_URL is configured");

const addressRoute = readFileSync(
  new URL("../src/app/api/addresses/route.ts", import.meta.url),
  "utf8",
);
const addressIdRoute = readFileSync(
  new URL("../src/app/api/addresses/[id]/route.ts", import.meta.url),
  "utf8",
);
const addressServer = readFileSync(
  new URL("../src/lib/addresses/server.ts", import.meta.url),
  "utf8",
);
const addressQuery = readFileSync(
  new URL("../src/lib/query/addresses.ts", import.meta.url),
  "utf8",
);
const addressBook = readFileSync(
  new URL("../src/components/account/address-book.tsx", import.meta.url),
  "utf8",
);
const accountPage = readFileSync(
  new URL("../src/app/(store)/(protected)/account/page.tsx", import.meta.url),
  "utf8",
);
const accountMenu = readFileSync(
  new URL("../src/components/layout/account-menu.tsx", import.meta.url),
  "utf8",
);
const checkoutView = readFileSync(
  new URL("../src/components/checkout/checkout-view.tsx", import.meta.url),
  "utf8",
);
const addressValidation = readFileSync(
  new URL("../src/lib/validation/addresses.ts", import.meta.url),
  "utf8",
);

const ADDRESS = {
  name: "FreshCart Address Test",
  details: "12 Checkout Street",
  phone: "01012345678",
  city: "Cairo",
};

const MARKER = `FreshCart address test ${Date.now()}`;
const NONEXISTENT_ID = "aaaaaaaaaaaaaaaaaaaaaaaa";

async function mockRequest(pathname, init) {
  const response = await fetch(`${MOCK}${pathname}`, init);
  const body = await response.json().catch(() => null);
  return { response, body };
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

function authHeaders(cookies, extra = {}) {
  return jsonHeaders({ Cookie: cookies, ...extra });
}

function noStore(response, label) {
  assert(
    /no-store/i.test(response.headers.get("cache-control") ?? ""),
    `${label} is not publicly cacheable`,
  );
}

function assertNoSecrets(text, label, token) {
  assert(
    !/axios|authorization|bearer/i.test(text),
    `${label} never leaks upstream internals`,
  );
  assert(!text.includes(token), `${label} never leaks the session JWT`);
}

async function listAddresses(cookies) {
  return request("/api/addresses", { headers: { Cookie: cookies } });
}

await waitForServer();
await configure({
  addressListStatus: 0,
  addressAddStatus: 0,
  addressDeleteStatus: 0,
});

console.log("\nA. Address routes require a verified session");
{
  for (const [method, path, body] of [
    ["GET", "/api/addresses", undefined],
    ["POST", "/api/addresses", JSON.stringify(ADDRESS)],
    [
      "DELETE",
      `/api/addresses/${NONEXISTENT_ID}`,
      undefined,
    ],
  ]) {
    const result = await request(path, {
      method,
      headers: method === "GET" ? {} : jsonHeaders(),
      ...(body ? { body } : {}),
    });

    assert(
      result.response.status === 401,
      `unauthenticated ${method} ${path} returns 401 (got ${result.response.status})`,
    );
    noStore(result.response, `unauthenticated ${method} ${path}`);
  }
}

const accountA = uniqueAccount();
const registeredA = await registerAccount(accountA);
const cookiesA = registeredA.cookies;
const tokenA = registeredA.cookies.includes("fc_token=")
  ? decodeURIComponent(
      registeredA.cookies
        .split("; ")
        .find((pair) => pair.startsWith("fc_token="))
        .slice("fc_token=".length),
    )
  : "";
assert(Boolean(tokenA), "account A has a session token");

const accountB = uniqueAccount();
const registeredB = await registerAccount(accountB);
const cookiesB = registeredB.cookies;

console.log("\nB. CSRF and request-size guards");
{
  const crossOrigin = await request("/api/addresses", {
    method: "POST",
    headers: authHeaders(cookiesA, { Origin: "https://evil.example" }),
    body: JSON.stringify(ADDRESS),
  });
  assert(
    crossOrigin.response.status === 403,
    `cross-origin address creation is blocked (got ${crossOrigin.response.status})`,
  );
  assertNoSecrets(JSON.stringify(crossOrigin.body), "cross-origin rejection", tokenA);

  const crossOriginDelete = await request(
    `/api/addresses/${NONEXISTENT_ID}`,
    {
      method: "DELETE",
      headers: authHeaders(cookiesA, { Origin: "https://evil.example" }),
    },
  );
  assert(
    crossOriginDelete.response.status === 403,
    `cross-origin address deletion is blocked (got ${crossOriginDelete.response.status})`,
  );

  const nonJson = await request("/api/addresses", {
    method: "POST",
    headers: {
      Origin: ORIGIN,
      Cookie: cookiesA,
      "Content-Type": "text/plain",
    },
    body: "details=1",
  });
  assert(nonJson.response.status === 415, "non-JSON address bodies return 415");

  const badJson = await request("/api/addresses", {
    method: "POST",
    headers: authHeaders(cookiesA),
    body: "{",
  });
  assert(badJson.response.status === 400, "invalid JSON address bodies return 400");

  const oversized = await request("/api/addresses", {
    method: "POST",
    headers: authHeaders(cookiesA),
    body: JSON.stringify({ ...ADDRESS, details: "x".repeat(9_000) }),
  });
  assert(
    oversized.response.status === 413,
    `oversized address bodies return 413 (got ${oversized.response.status})`,
  );
}

console.log("\nC. Invalid payloads are rejected before the upstream call");
{
  const before = await mockStats();
  const invalidBodies = [
    {},
    { details: "12 Checkout Street", phone: "01012345678" },
    { ...ADDRESS, details: "abcd" },
    { ...ADDRESS, phone: "not-a-phone" },
    { ...ADDRESS, city: "C" },
    { ...ADDRESS, name: "x".repeat(61) },
  ];

  for (const body of invalidBodies) {
    const result = await request("/api/addresses", {
      method: "POST",
      headers: authHeaders(cookiesA),
      body: JSON.stringify(body),
    });

    assert(
      result.response.status === 400,
      `invalid address ${JSON.stringify(body)} returns 400 (got ${result.response.status})`,
    );
    assert(
      result.body.code === "validation_error",
      "invalid addresses are reported as validation errors",
    );
    assert(
      typeof result.body.fieldErrors === "object",
      "invalid addresses return field errors",
    );
  }

  const after = await mockStats();
  assert(
    after.addressAdds === before.addressAdds,
    "invalid addresses never reach the upstream POST",
  );

  const list = await listAddresses(cookiesA);
  assert(
    list.response.status === 200 && list.body.data.length === 0,
    "invalid posts leave the address list empty",
  );
}

console.log("\nD. A valid address is added and scoped to its owner");
let createdId = null;
{
  const added = await request("/api/addresses", {
    method: "POST",
    headers: authHeaders(cookiesA),
    body: JSON.stringify({
      ...ADDRESS,
      name: `  ${ADDRESS.name}  `,
      details: `  ${MARKER}  `,
    }),
  });

  assert(
    added.response.status === 200,
    `address creation succeeds (got ${added.response.status})`,
  );
  noStore(added.response, "POST /api/addresses");
  assert(Array.isArray(added.body.data), "address creation returns the list");
  assert(
    added.body.data.length === 1,
    "address creation returns the updated list",
  );
  assertNoSecrets(JSON.stringify(added.body), "address creation", tokenA);

  const created = added.body.data[0];
  createdId = created._id;
  assert(
    /^[a-f0-9]{24}$/i.test(createdId),
    "the created address has a valid ObjectId",
  );
  assert(created.details === MARKER, "the marker is stored without whitespace");
  assert(created.city === ADDRESS.city, "the city is stored");
  assert(created.phone === ADDRESS.phone, "the phone is stored");

  const stats = await mockStats();
  assert(stats.addressAdds === 1, "the upstream add is called once");
  assert(
    stats.lastAddressPayload?.details === MARKER,
    "the upstream receives the trimmed street address",
  );
  assert(
    stats.lastAddressPayload?.name === ADDRESS.name,
    "the upstream receives the trimmed name",
  );

  const listed = await listAddresses(cookiesA);
  assert(
    listed.body.data.some((address) => address._id === createdId),
    "the new address appears in the owner's list",
  );
}

console.log("\nE. Another account cannot see or delete the address");
{
  const otherList = await listAddresses(cookiesB);
  assert(otherList.response.status === 200, "account B can read its own list");
  assert(
    otherList.body.data.length === 0,
    "account B does not see account A's address",
  );

  const before = await mockStats();
  const crossDelete = await request(`/api/addresses/${createdId}`, {
    method: "DELETE",
    headers: authHeaders(cookiesB),
  });

  assert(
    crossDelete.response.status === 404,
    `a non-owned address returns 404 (got ${crossDelete.response.status})`,
  );
  assert(
    crossDelete.body.code === "not_found",
    "a non-owned address is reported as not found",
  );

  const after = await mockStats();
  assert(
    after.addressDeletes === before.addressDeletes,
    "the BFF does not call the upstream DELETE for a non-owned address",
  );

  const ownerList = await listAddresses(cookiesA);
  assert(
    ownerList.body.data.some((address) => address._id === createdId),
    "the non-owned delete attempt leaves the owner's address intact",
  );
}

console.log("\nF. Malformed and nonexistent ids are rejected");
{
  const before = await mockStats();

  const malformed = await request("/api/addresses/not-an-object-id", {
    method: "DELETE",
    headers: authHeaders(cookiesA),
  });
  assert(
    malformed.response.status === 400,
    `a malformed address id returns 400 (got ${malformed.response.status})`,
  );
  assert(
    malformed.body.code === "validation_error",
    "a malformed id is a validation error",
  );

  const nonexistent = await request(`/api/addresses/${NONEXISTENT_ID}`, {
    method: "DELETE",
    headers: authHeaders(cookiesA),
  });
  assert(
    nonexistent.response.status === 404,
    `a nonexistent address returns 404 (got ${nonexistent.response.status})`,
  );

  const after = await mockStats();
  assert(
    after.addressDeletes === before.addressDeletes,
    "neither rejected id reaches the upstream DELETE",
  );
}

console.log("\nG. The owner can remove the address");
{
  const removed = await request(`/api/addresses/${createdId}`, {
    method: "DELETE",
    headers: authHeaders(cookiesA),
  });

  assert(
    removed.response.status === 200,
    `address removal succeeds (got ${removed.response.status})`,
  );
  noStore(removed.response, "DELETE /api/addresses/:id");
  assert(Array.isArray(removed.body.data), "removal returns the list");
  assert(removed.body.data.length === 0, "removal returns the updated list");
  assertNoSecrets(JSON.stringify(removed.body), "address removal", tokenA);

  const stats = await mockStats();
  assert(stats.addressDeletes === 1, "the upstream delete is called once");
  assert(
    stats.lastAddressDeleteId === createdId,
    "the upstream receives the exact owned address id",
  );

  const listed = await listAddresses(cookiesA);
  assert(listed.body.data.length === 0, "the removed address is gone");
  createdId = null;
}

console.log("\nH. Upstream failures map to safe errors");
{
  await configure({ addressAddStatus: 500 });
  const addFailure = await request("/api/addresses", {
    method: "POST",
    headers: authHeaders(cookiesA),
    body: JSON.stringify(ADDRESS),
  });
  assert(
    addFailure.response.status === 502,
    `an upstream add failure returns 502 (got ${addFailure.response.status})`,
  );
  assertNoSecrets(JSON.stringify(addFailure.body), "add failure", tokenA);
  assert(
    !JSON.stringify(addFailure.body).includes("synthetic address add failure"),
    "the upstream failure message is not exposed",
  );

  await configure({ addressAddStatus: 0, addressListStatus: 500 });
  const listFailure = await listAddresses(cookiesA);
  assert(
    listFailure.response.status === 502,
    `an upstream list failure returns 502 (got ${listFailure.response.status})`,
  );
  noStore(listFailure.response, "failed GET /api/addresses");

  const deleteFailure = await request(`/api/addresses/${NONEXISTENT_ID}`, {
    method: "DELETE",
    headers: authHeaders(cookiesA),
  });
  assert(
    deleteFailure.response.status === 502,
    `a failed ownership lookup fails closed with 502 (got ${deleteFailure.response.status})`,
  );

  await configure({ addressListStatus: 0, addressAddStatus: 0 });

  const added = await request("/api/addresses", {
    method: "POST",
    headers: authHeaders(cookiesA),
    body: JSON.stringify(ADDRESS),
  });
  const addressId = added.body.data?.[0]?._id;
  assert(Boolean(addressId), "a fixture address is added for the delete failure");

  await configure({ addressDeleteStatus: 500 });
  const ownedDeleteFailure = await request(`/api/addresses/${addressId}`, {
    method: "DELETE",
    headers: authHeaders(cookiesA),
  });
  assert(
    ownedDeleteFailure.response.status === 502,
    `an upstream delete failure returns 502 (got ${ownedDeleteFailure.response.status})`,
  );
  assertNoSecrets(
    JSON.stringify(ownedDeleteFailure.body),
    "delete failure",
    tokenA,
  );

  await configure({ addressDeleteStatus: 0 });
  const cleanup = await request(`/api/addresses/${addressId}`, {
    method: "DELETE",
    headers: authHeaders(cookiesA),
  });
  assert(cleanup.response.status === 200, "the delete-failure fixture is cleaned up");
}

console.log("\nI. Source contracts");
{
  assert(
    addressRoute.includes("assertSameOrigin(request)"),
    "the address POST checks the request origin",
  );
  assert(
    addressRoute.includes("requireSession(request)"),
    "the address POST derives identity from the session",
  );
  assert(
    addressRoute.includes("addressInputSchema"),
    "the address POST validates its input",
  );
  assert(
    addressRoute.includes("maxBytes"),
    "the address POST limits the request size",
  );
  assert(
    addressRoute.includes("noStoreHeaders()"),
    "the address POST is not cacheable",
  );
  assert(
    !/request\.json\(\)/.test(addressRoute),
    "the address POST does not bypass the bounded JSON reader",
  );

  assert(
    addressIdRoute.includes("parseAddressId"),
    "the delete route validates the ObjectId",
  );
  assert(
    addressIdRoute.includes("getSessionAddresses"),
    "the delete route loads the owner's list",
  );
  assert(
    addressIdRoute.includes("assertAddressOwned"),
    "the delete route checks ownership",
  );
  assert(
    addressIdRoute.lastIndexOf("assertAddressOwned(") <
      addressIdRoute.lastIndexOf("removeAddressUpstream("),
    "ownership is checked before the upstream DELETE",
  );
  assert(
    !addressIdRoute.includes("export async function PUT") &&
      !addressIdRoute.includes("export async function PATCH"),
    "no unsupported address update route exists",
  );

  assert(
    addressServer.includes("addresses.data.some"),
    "the ownership helper compares against the session list",
  );
  assert(
    addressServer.includes('new ApiError(404, "Address not found."'),
    "a non-owned address fails closed as 404",
  );
  assert(
    !addressServer.includes("userId") && !addressServer.includes("user.id"),
    "the address server helpers accept no client user id",
  );

  assert(
    addressQuery.includes("queryKeys.addresses"),
    "mutations share the existing address query key",
  );
  assert(
    addressQuery.includes("staleTime: 60_000"),
    "the existing stale time is preserved",
  );
  assert(
    addressQuery.includes("enabled: isAuthenticated"),
    "the address query still requires authentication",
  );
  assert(
    addressQuery.includes("invalidateQueries({ queryKey: queryKeys.addresses }"),
    "mutations invalidate the shared address query",
  );
  assert(
    addressQuery.includes("setQueryData<AddressesResponse>"),
    "mutations reconcile the shared cache immediately",
  );

  assert(
    accountPage.includes('id="addresses"'),
    "the account page exposes the address anchor",
  );
  assert(
    accountPage.includes("<AddressBook />"),
    "the account page renders the address book",
  );
  assert(
    accountMenu.includes('href="/account#addresses"'),
    "the account menu links to the address book",
  );
  assert(
    checkoutView.includes('from "@/lib/query/addresses"'),
    "checkout uses the shared address query",
  );
  assert(
    checkoutView.includes('href="/account#addresses"'),
    "checkout links to the address book instead of calling it read-only",
  );
  assert(
    checkoutView.includes("applyAddress"),
    "checkout address selection is preserved",
  );

  assert(
    addressBook.includes("useAddAddress"),
    "the address book can add addresses",
  );
  assert(
    addressBook.includes("useRemoveAddress"),
    "the address book can remove addresses",
  );
  assert(
    !addressBook.includes("useUpdateAddress") &&
      !addressBook.includes("setDefault"),
    "the address book has no unsupported edit/default actions",
  );

  assert(
    addressValidation.includes("/^[a-f0-9]{24}$/i"),
    "the address id rule rejects malformed ObjectIds",
  );
}

console.log("\nAll synthetic address-book checks passed.");
