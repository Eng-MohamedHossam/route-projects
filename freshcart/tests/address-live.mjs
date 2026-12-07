import { randomUUID } from "node:crypto";

import {
  assert,
  jsonHeaders,
  registerAccount,
  request,
  uniqueAccount,
  waitForServer,
} from "./lib.mjs";

/**
 * Live address-book suite (disposable accounts only).
 *
 * This suite creates exactly one clearly marked address, verifies its exact
 * ObjectId, and removes only that id. It refuses to start when either account
 * already has addresses, so it can never delete pre-existing data. No COD order
 * or Stripe Checkout Session is created.
 */

const MARKER = `FreshCart live address test ${Date.now()} ${randomUUID().slice(0, 8)}`;
const NONEXISTENT_ID = "bbbbbbbbbbbbbbbbbbbbbbbb";

function authHeaders(cookies, extra = {}) {
  return jsonHeaders({ Cookie: cookies, ...extra });
}

function noStore(response, label) {
  assert(
    /no-store/i.test(response.headers.get("cache-control") ?? ""),
    `${label} is not publicly cacheable`,
  );
}

function cookieValue(cookies, name) {
  const pair = cookies
    .split("; ")
    .find((entry) => entry.startsWith(`${name}=`));
  return pair ? decodeURIComponent(pair.slice(name.length + 1)) : null;
}

async function listAddresses(cookies) {
  return request("/api/addresses", { headers: { Cookie: cookies } });
}

await waitForServer();

const accountA = uniqueAccount();
const registeredA = await registerAccount(accountA);
const cookiesA = registeredA.cookies;
const tokenA = cookieValue(cookiesA, "fc_token");
assert(Boolean(tokenA), "account A has a session token");

let createdId = null;
let cleanupNote = "no test address was created";
let cleanupError = null;

try {
  console.log("\nA. A disposable account starts with an empty address book");
  {
    const baseline = await listAddresses(cookiesA);
    assert(
      baseline.response.status === 200,
      `the baseline address list loads (got ${baseline.response.status})`,
    );
    noStore(baseline.response, "GET /api/addresses");

    if (baseline.body.data.length !== 0) {
      throw new Error(
        "ASSERT FAILED: the disposable account already has addresses; refusing to create or delete anything",
      );
    }
    assert(
      baseline.body.data.length === 0,
      "the disposable account has no pre-existing addresses",
    );
    assert(
      !JSON.stringify(baseline.body).includes(tokenA),
      "the address list never contains the session JWT",
    );
  }

  console.log("\nB. Invalid input is rejected before any address is created");
  {
    for (const body of [
      {},
      { details: "12 Live Street", phone: "not-a-phone", city: "Cairo" },
      { details: "abc", phone: "01012345678", city: "Cairo" },
    ]) {
      const result = await request("/api/addresses", {
        method: "POST",
        headers: authHeaders(cookiesA),
        body: JSON.stringify(body),
      });
      assert(
        result.response.status === 400,
        `invalid live address ${JSON.stringify(body)} returns 400 (got ${result.response.status})`,
      );
      assert(
        result.body.code === "validation_error",
        "the live validation failure is a validation error",
      );
    }

    const stillEmpty = await listAddresses(cookiesA);
    assert(
      stillEmpty.body.data.length === 0,
      "invalid live posts did not create an address",
    );
  }

  console.log("\nC. A marked address is created and its exact id verified");
  {
    const added = await request("/api/addresses", {
      method: "POST",
      headers: authHeaders(cookiesA),
      body: JSON.stringify({
        name: "FreshCart Live Test",
        details: `  ${MARKER}  `,
        phone: "01012345678",
        city: "Cairo",
      }),
    });

    assert(
      added.response.status === 200,
      `live address creation succeeds (got ${added.response.status})`,
    );
    noStore(added.response, "POST /api/addresses");
    assert(
      Array.isArray(added.body.data),
      "live address creation returns a list",
    );
    assert(
      !JSON.stringify(added.body).includes(tokenA),
      "live address creation never returns the session JWT",
    );

    const created = added.body.data.find(
      (address) => address.details === MARKER,
    );
    assert(Boolean(created), "the marked address appears in the returned list");
    assert(
      /^[a-f0-9]{24}$/i.test(created._id),
      "the created address has a valid ObjectId",
    );

    createdId = created._id;
    assert(created.name === "FreshCart Live Test", "the name is stored");
    assert(created.phone === "01012345678", "the phone is stored");
    assert(created.city === "Cairo", "the city is stored");

    const listed = await listAddresses(cookiesA);
    assert(
      listed.body.data.some((address) => address._id === createdId),
      "the exact created id is visible in the owner's list",
    );
  }

  console.log("\nD. A second disposable account cannot see or delete the address");
  {
    const accountB = uniqueAccount();
    const registeredB = await registerAccount(accountB);
    const cookiesB = registeredB.cookies;

    const baselineB = await listAddresses(cookiesB);
    assert(
      baselineB.response.status === 200,
      "account B can read its own address list",
    );
    if (baselineB.body.data.length !== 0) {
      throw new Error(
        "ASSERT FAILED: the second disposable account already has addresses",
      );
    }
    assert(
      baselineB.body.data.length === 0,
      "account B starts with no addresses",
    );

    const crossDelete = await request(`/api/addresses/${createdId}`, {
      method: "DELETE",
      headers: authHeaders(cookiesB),
    });
    assert(
      crossDelete.response.status === 404,
      `a non-owned live address returns 404 (got ${crossDelete.response.status})`,
    );
    assert(
      crossDelete.body.code === "not_found",
      "the non-owned live address is reported as not found",
    );

    const ownerAfter = await listAddresses(cookiesA);
    assert(
      ownerAfter.body.data.some((address) => address._id === createdId),
      "the owner's address survives the cross-account delete attempt",
    );

    // The synthetic suite proves the BFF never calls the upstream DELETE for a
    // non-owned id. Here we additionally confirm the owner still sees it.
  }

  console.log("\nE. Malformed and nonexistent ids are rejected");
  {
    const malformed = await request("/api/addresses/not-an-object-id", {
      method: "DELETE",
      headers: authHeaders(cookiesA),
    });
    assert(
      malformed.response.status === 400,
      `a malformed live id returns 400 (got ${malformed.response.status})`,
    );

    const nonexistent = await request(`/api/addresses/${NONEXISTENT_ID}`, {
      method: "DELETE",
      headers: authHeaders(cookiesA),
    });
    assert(
      nonexistent.response.status === 404,
      `a nonexistent live id returns 404 (got ${nonexistent.response.status})`,
    );

    const stillThere = await listAddresses(cookiesA);
    assert(
      stillThere.body.data.some((address) => address._id === createdId),
      "rejected ids leave the owned address intact",
    );
  }

  console.log("\nF. The owner removes the exact test address");
  {
    const removed = await request(`/api/addresses/${createdId}`, {
      method: "DELETE",
      headers: authHeaders(cookiesA),
    });

    assert(
      removed.response.status === 200,
      `live address removal succeeds (got ${removed.response.status})`,
    );
    noStore(removed.response, "DELETE /api/addresses/:id");
    assert(
      Array.isArray(removed.body.data),
      "live address removal returns the list",
    );
    assert(
      !removed.body.data.some((address) => address._id === createdId),
      "the removed id is gone from the returned list",
    );
    assert(
      !JSON.stringify(removed.body).includes(tokenA),
      "live address removal never returns the session JWT",
    );

    const finalList = await listAddresses(cookiesA);
    assert(
      finalList.body.data.length === 0,
      "the disposable account ends with no addresses",
    );

    cleanupNote = `removed exactly ${createdId} and verified the list is empty`;
    createdId = null;
  }
} finally {
  if (createdId) {
    try {
      const current = await listAddresses(cookiesA);
      if (current.body.data?.some((address) => address._id === createdId)) {
        const removed = await request(`/api/addresses/${createdId}`, {
          method: "DELETE",
          headers: authHeaders(cookiesA),
        });
        if (removed.response.status !== 200) {
          cleanupError = new Error(
            `ASSERT FAILED: live cleanup returned ${removed.response.status}`,
          );
        } else {
          cleanupNote = `removed exactly ${createdId} during finally`;
        }
      } else {
        cleanupNote = `test address ${createdId} was already gone`;
      }

      const after = await listAddresses(cookiesA);
      if (after.body.data?.some((address) => address._id === createdId)) {
        cleanupError = new Error(
          "ASSERT FAILED: the live test address still exists after cleanup",
        );
      }
    } catch (error) {
      cleanupError = error;
    }
  }

  console.log(`\nLive address cleanup: ${cleanupNote}`);
}

if (cleanupError) throw cleanupError;

console.log("\nAll live address-book checks passed.");
