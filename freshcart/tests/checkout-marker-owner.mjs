import {
  assert,
  jsonHeaders,
  registerAccount,
  request,
  uniqueAccount,
  waitForServer,
} from "./lib.mjs";

/**
 * Route-level ownership verification for the tab-scoped checkout marker.
 *
 * The browser cannot verify the marker's HMAC, so it asks this route before
 * showing a previous-attempt warning. These cases pin the contract: a marker is
 * valid only for the account it was issued to, another account's marker is
 * hidden (invalid) but remains recoverable by its owner, and malformed or
 * tampered envelopes are rejected without exposing the signature.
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
  return response.body.marker;
}

function flipSignature(marker) {
  const last = marker.signature.slice(-1);
  const next = last === "0" ? "1" : "0";
  return { ...marker, signature: marker.signature.slice(0, -1) + next };
}

async function markerStatus(cookies, marker) {
  return request("/api/checkout/marker", {
    method: "POST",
    headers: authHeaders(cookies),
    body: JSON.stringify(marker ? { marker } : {}),
  });
}

await waitForServer();

console.log("\nA. The issuing account sees its marker as valid");
{
  const account = await registerAccount(uniqueAccount());
  const marker = await createMarker(account.cookies);

  const result = await markerStatus(account.cookies, marker);
  assert(result.response.status === 200, "a valid marker returns 200");
  noStore(result.response, "marker ownership check");
  assert(result.body.status === "valid", "the owner's marker is valid");
  assert(
    !JSON.stringify(result.body).includes(marker.signature),
    "the signature is never echoed back to the browser",
  );
  assert(
    Object.keys(result.body).length === 1,
    "the response exposes only the status field",
  );
}

console.log("\nB. Another account's marker is invalid but stays recoverable");
{
  const owner = await registerAccount(uniqueAccount());
  const other = await registerAccount(uniqueAccount());
  const marker = await createMarker(owner.cookies);

  const otherResult = await markerStatus(other.cookies, marker);
  assert(otherResult.response.status === 200, "the check does not error");
  assert(
    otherResult.body.status === "invalid",
    "a marker issued to another account is invalid for this session",
  );

  // The warning is hidden for the other account, but the marker is not
  // destroyed: the rightful owner still resolves it after switching back.
  const ownerResult = await markerStatus(owner.cookies, marker);
  assert(
    ownerResult.body.status === "valid",
    "the rightful owner can still recover the unresolved attempt",
  );
}

console.log("\nC. A legitimate new checkout discards the wrong-user marker");
{
  const owner = await registerAccount(uniqueAccount());
  const other = await registerAccount(uniqueAccount());
  const ownerMarker = await createMarker(owner.cookies);

  // This is what the client does after hiding the wrong-user warning: it still
  // submits the stored marker. The server must ignore it and issue a fresh
  // envelope rather than append to another account's attempts.
  const fresh = await createMarker(other.cookies, ownerMarker);
  assert(
    fresh.sequence === 1,
    "the wrong-user marker is discarded instead of appended",
  );
  assert(
    fresh.attempts.length === 1,
    "the fresh marker starts with a single attempt",
  );

  const freshStatus = await markerStatus(other.cookies, fresh);
  assert(
    freshStatus.body.status === "valid",
    "the newly issued marker belongs to the new account",
  );
}

console.log("\nD. No marker, tampering, and malformed bodies");
{
  const account = await registerAccount(uniqueAccount());

  const none = await markerStatus(account.cookies, null);
  assert(none.response.status === 200, "an empty check returns 200");
  assert(none.body.status === "none", "no marker reports none");

  const marker = await createMarker(account.cookies);

  const flipped = await markerStatus(account.cookies, flipSignature(marker));
  assert(
    flipped.body.status === "invalid",
    "a flipped signature is invalid",
  );

  const edited = {
    ...marker,
    attempts: marker.attempts.map((attempt, index) =>
      index === 0 ? { ...attempt, itemCount: attempt.itemCount + 1 } : attempt,
    ),
  };
  const editedResult = await markerStatus(account.cookies, edited);
  assert(
    editedResult.body.status === "invalid",
    "editing an attempt invalidates the marker",
  );

  const malformed = await request("/api/checkout/marker", {
    method: "POST",
    headers: authHeaders(account.cookies),
    body: JSON.stringify({ marker: { version: 2 } }),
  });
  assert(
    malformed.response.status === 400,
    "a structurally invalid marker body is rejected",
  );
  assert(
    malformed.body.code === "validation_error",
    "the malformed marker reports a validation error",
  );
}

console.log("\nE. Session, origin, and method guards");
{
  const anonymous = await request("/api/checkout/marker", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({}),
  });
  assert(
    anonymous.response.status === 401,
    "anonymous ownership checks require a session",
  );

  const account = await registerAccount(uniqueAccount());
  const crossOrigin = await request("/api/checkout/marker", {
    method: "POST",
    headers: authHeaders(account.cookies, { Origin: "https://evil.example" }),
    body: JSON.stringify({}),
  });
  assert(
    crossOrigin.response.status === 403,
    "cross-origin ownership checks are blocked",
  );

  const wrongMethod = await request("/api/checkout/marker", {
    method: "GET",
    headers: authHeaders(account.cookies),
  });
  assert(
    wrongMethod.response.status === 405,
    "only POST is supported",
  );
}

console.log("\nAll marker ownership tests passed.");
