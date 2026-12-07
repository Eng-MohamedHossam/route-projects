import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { toSafeLog } = require("./.tmp/safe-error.js");

// Synthetic token-shaped fixture; not a credential.
const JWT = [
  Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
    "base64url",
  ),
  Buffer.from(JSON.stringify({ id: "test-user" })).toString("base64url"),
  "test-signature",
].join(".");

// Synthetic secret used only to prove redaction.
const PASSWORD = `TestOnly-${randomUUID()}`;

function serialized(value) {
  return JSON.stringify(value);
}

console.log("\nSafe error logging");

{
  const error = new Error(
    `Request failed token=${JWT} with password=${PASSWORD}`,
  );
  error.name = "AxiosError";
  error.status = 401;
  error.code = "ERR_BAD_REQUEST";
  error.config = {
    headers: {
      token: JWT,
      Cookie: "fc_token=another-secret",
      Authorization: `Bearer ${JWT}`,
    },
  };
  error.response = { status: 401, data: { message: "upstream detail" } };
  error.cause = { config: { headers: { token: JWT } } };

  const safe = toSafeLog(error);
  const text = serialized(safe);

  assert.equal(safe.name, "AxiosError");
  assert.equal(safe.status, 401);
  assert.equal(safe.code, "ERR_BAD_REQUEST");
  assert.ok(!text.includes(JWT), "JWT must not appear in the log payload");
  assert.ok(
    !text.includes(PASSWORD),
    "password must not appear in the log payload",
  );
  assert.ok(
    !text.includes("fc_token"),
    "cookie value must not appear in the log payload",
  );
  assert.ok(
    !text.includes("Authorization"),
    "authorization header must not appear",
  );
  assert.ok(!text.includes("config"), "request config must not be logged");
  assert.ok(!text.includes("cause"), "error cause must not be logged");
  assert.ok(!text.includes("upstream detail"), "response body must not be logged");
  assert.ok(!("stack" in safe), "stack must not be logged");
  console.log("  ok  Axios-shaped errors are reduced to safe scalars");
}

{
  const safe = toSafeLog(`boom ${JWT}`);
  const text = serialized(safe);
  assert.equal(safe.name, "UnknownError");
  assert.ok(!text.includes(JWT), "JWT in a thrown string is redacted");
  assert.ok(text.includes("[redacted-jwt]"), "redaction marker is present");
  console.log("  ok  thrown strings are redacted");
}

{
  const safe = toSafeLog({
    token: JWT,
    config: { headers: { token: JWT } },
  });
  assert.deepEqual(safe, {
    name: "UnknownError",
    message: "Non-error value thrown",
  });
  assert.ok(!serialized(safe).includes(JWT));
  console.log("  ok  non-error objects are never serialized");
}

{
  const safe = toSafeLog(undefined);
  assert.deepEqual(safe, {
    name: "UnknownError",
    message: "Non-error value thrown",
  });
  console.log("  ok  unknown thrown values are handled");
}

console.log("\nAll safe-error tests passed.");
