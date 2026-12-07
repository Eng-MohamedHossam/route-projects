import { assert, request, waitForServer } from "./lib.mjs";

await waitForServer();

console.log("\nProduction fails closed without APP_URL");

const { response, body } = await request("/api/auth/login", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    email: `nobody.${Date.now()}@example.com`,
    password: "not-a-real-password",
  }),
});

assert(
  response.status === 500,
  `state-changing request is rejected without APP_URL (got ${response.status})`,
);
assert(!body?.token, "no token is issued");
assert(
  /something went wrong/i.test(body?.message ?? ""),
  "the response is generic and does not leak configuration",
);

console.log("\nFail-closed test passed.");
