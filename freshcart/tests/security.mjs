import http from "node:http";

import {
  BASE,
  assert,
  cookieHeader,
  jsonHeaders,
  registerAccount,
  request,
  uniqueAccount,
  waitForServer,
} from "./lib.mjs";

await waitForServer();

const port = Number(new URL(BASE).port || "80");

function rawRequest({ path, method = "GET", headers = {}, body }) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port, path, method, headers },
      (res) => {
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          data += chunk;
        });
        res.on("end", () => resolve({ status: res.statusCode, body: data }));
      },
    );
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

const account = uniqueAccount();
const registered = await registerAccount(account);
const cookies = registered.cookies;

console.log("\nA. Account update with unchanged email");
{
  const update = await request("/api/account", {
    method: "PUT",
    headers: jsonHeaders({ Cookie: cookies }),
    body: JSON.stringify({
      name: "FreshCart Security User",
      email: account.email,
      phone: account.phone,
    }),
  });
  assert(
    update.response.status === 200,
    `unchanged email is omitted upstream (got ${update.response.status})`,
  );
  assert(update.body.user.email === account.email, "email is preserved");

  const blocked = await request("/api/account", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://evil.example",
      Cookie: cookies,
    },
    body: JSON.stringify({ name: "Hacked" }),
  });
  assert(
    blocked.response.status === 403,
    "cross-origin account update is blocked",
  );
}

console.log("\nB. Invalid token handling");
{
  const invalid = await request("/api/auth/session", {
    headers: { Cookie: "fc_token=not-a-real-token" },
  });
  assert(
    invalid.response.status === 200,
    "invalid token returns a null session",
  );
  assert(invalid.body.user === null, "invalid token does not authenticate");
  assert(
    invalid.response.headers
      .getSetCookie()
      .some(
        (cookie) =>
          cookie.startsWith("fc_token=") && /Max-Age=0/i.test(cookie),
      ),
    "invalid token cookie is cleared",
  );
}

console.log("\nC. Password change re-login");
{
  const newPassword = `N${account.password}`;

  const change = await request("/api/auth/change-password", {
    method: "PUT",
    headers: jsonHeaders({ Cookie: cookies }),
    body: JSON.stringify({
      currentPassword: account.password,
      password: newPassword,
      rePassword: newPassword,
    }),
  });
  assert(change.response.status === 200, "password change succeeds");
  assert(
    change.body.user?.name === "FreshCart Security User",
    "name fallback survives a token without a name claim",
  );
  const newCookies = cookieHeader(change.response);
  assert(Boolean(newCookies), "password change sets a replacement token");

  const newSession = await request("/api/auth/session", {
    headers: { Cookie: newCookies },
  });
  assert(
    newSession.body.user?.email === account.email,
    "replacement token authenticates",
  );

  const oldLogin = await request("/api/auth/login", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({
      email: account.email,
      password: account.password,
    }),
  });
  assert(oldLogin.response.status === 401, "old password no longer works");

  const newLogin = await request("/api/auth/login", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({ email: account.email, password: newPassword }),
  });
  assert(newLogin.response.status === 200, "new password works");
}

console.log("\nD. Account enumeration is normalised");
{
  const unknownEmail = `freshcart.unknown.${Date.now()}@example.com`;

  const knownForgot = await request("/api/auth/forgot-password", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({ email: account.email }),
  });
  const unknownForgot = await request("/api/auth/forgot-password", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({ email: unknownEmail }),
  });

  assert(
    knownForgot.response.status === 200 &&
      unknownForgot.response.status === 200,
    "forgot-password returns 200 for known and unknown emails",
  );
  assert(
    JSON.stringify(knownForgot.body) === JSON.stringify(unknownForgot.body),
    "forgot-password bodies are identical",
  );
  assert(
    !JSON.stringify(unknownForgot.body).includes(unknownEmail) &&
      !/no user/i.test(unknownForgot.body.message ?? ""),
    "forgot-password never echoes the address or upstream message",
  );

  const resetProbePassword = `R${account.password}`;

  const knownReset = await request("/api/auth/reset-password", {
    method: "PUT",
    headers: jsonHeaders(),
    body: JSON.stringify({
      email: account.email,
      newPassword: resetProbePassword,
    }),
  });
  const unknownReset = await request("/api/auth/reset-password", {
    method: "PUT",
    headers: jsonHeaders(),
    body: JSON.stringify({
      email: unknownEmail,
      newPassword: resetProbePassword,
    }),
  });

  assert(
    knownReset.response.status === 400 && unknownReset.response.status === 400,
    "reset-password returns the same status for known and unknown emails",
  );
  assert(
    JSON.stringify(knownReset.body) === JSON.stringify(unknownReset.body),
    "reset-password bodies are identical",
  );
  assert(
    !JSON.stringify(unknownReset.body).includes(unknownEmail) &&
      !/no user/i.test(unknownReset.body.message ?? ""),
    "reset-password never echoes the address or upstream message",
  );
}

console.log("\nE. Production origin and Host validation");
{
  const payload = JSON.stringify({
    email: `nobody.${Date.now()}@example.com`,
    password: "not-a-real-password",
  });

  const forgedHost = await rawRequest({
    path: "/api/auth/login",
    method: "POST",
    headers: {
      Host: "evil.example",
      Origin: "http://evil.example",
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(payload),
    },
    body: payload,
  });
  assert(
    forgedHost.status === 403,
    `forged Host header is rejected (got ${forgedHost.status})`,
  );

  const crossSite = await request("/api/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Sec-Fetch-Site": "cross-site",
    },
    body: payload,
  });
  assert(
    crossSite.response.status === 403,
    "missing Origin with cross-site fetch metadata is rejected",
  );

  const sameOrigin = await request("/api/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Sec-Fetch-Site": "same-origin",
    },
    body: payload,
  });
  assert(
    sameOrigin.response.status !== 403,
    "missing Origin with same-origin fetch metadata is allowed",
  );

  const evilOrigin = await request("/api/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://evil.example",
    },
    body: payload,
  });
  assert(
    evilOrigin.response.status === 403,
    "cross-origin Origin header is rejected",
  );
}

console.log("\nAll security tests passed.");
