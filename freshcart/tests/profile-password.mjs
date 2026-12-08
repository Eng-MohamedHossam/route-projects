import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  assert,
  cookieHeader,
  jsonHeaders,
  registerAccount,
  request,
  uniqueAccount,
  waitForServer,
} from "./lib.mjs";

/**
 * Synthetic profile/password suite.
 *
 * It runs against the mock upstream so failures, unchanged-email rejection, and
 * token rotation are deterministic. No real account password, order, or
 * payment is created. The BFF routes, validation, session cookies, and verified
 * token boundaries are the real production code.
 */

const MOCK = process.env.MOCK_URL;
assert(typeof MOCK === "string" && MOCK.length > 0, "MOCK_URL is configured");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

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

function cookieValue(cookies, name) {
  const pair = cookies
    .split("; ")
    .find((entry) => entry.startsWith(`${name}=`));
  return pair ? decodeURIComponent(pair.slice(name.length + 1)) : null;
}

/** Keeps the existing token cookie and swaps in a refreshed fc_user hint. */
function withRefreshedHint(cookies, response) {
  const tokenPair = cookies
    .split("; ")
    .find((entry) => entry.startsWith("fc_token="));
  const hintPair = response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .find((pair) => pair.startsWith("fc_user="));

  return [tokenPair, hintPair].filter(Boolean).join("; ");
}

function assertNoSecrets(text, label, extra = []) {
  assert(
    !/axios|authorization|bearer/i.test(text),
    `${label} never leaks upstream internals`,
  );
  for (const value of extra) {
    assert(
      !text.includes(value),
      `${label} never leaks a sensitive value`,
    );
  }
}

await waitForServer();

const account = uniqueAccount();
const registered = await registerAccount(account);
let cookies = registered.cookies;
const userId = registered.id;
const token = cookieValue(cookies, "fc_token");
assert(Boolean(token), "the profile account has a session token");

await configure({ profileStatus: 0, passwordStatus: 0 });

// The profile is updated in section A; later sections assert against the
// current values rather than the original registration values.
const profile = {
  name: "FreshCart Updated Name",
  email: `profile.${Date.now()}@example.com`,
  phone: "01098765432",
};

console.log("\nA. A successful profile update refreshes the display hint");
{
  const result = await request("/api/account", {
    method: "PUT",
    headers: jsonHeaders({ Cookie: cookies }),
    body: JSON.stringify(profile),
  });

  assert(
    result.response.status === 200,
    `profile update succeeds (got ${result.response.status})`,
  );
  assert(
    /no-store/i.test(result.response.headers.get("cache-control") ?? ""),
    "the profile response is not publicly cacheable",
  );
  assert(result.body.user.id === userId, "the verified user id is preserved");
  assert(result.body.user.name === profile.name, "the new name is returned");
  assert(result.body.user.email === profile.email, "the new email is returned");
  assert(result.body.user.phone === profile.phone, "the new phone is returned");
  assert(result.body.user.role === "user", "the role is unchanged");
  assert(!("token" in result.body), "the profile response never includes a JWT");
  assertNoSecrets(JSON.stringify(result.body), "profile response", [token]);

  const stats = await mockStats();
  assert(
    stats.lastProfilePayload?.name === profile.name,
    "the upstream receives the new name",
  );
  assert(
    stats.lastProfilePayload?.email === profile.email,
    "the upstream receives a genuinely changed email",
  );

  cookies = withRefreshedHint(cookies, result.response);
  const session = await request("/api/auth/session", {
    headers: { Cookie: cookies },
  });
  assert(session.body.user?.id === userId, "the session id is unchanged");
  assert(session.body.user?.name === profile.name, "the session shows the new name");
  assert(session.body.user?.email === profile.email, "the session shows the new email");
  assert(session.body.user?.phone === profile.phone, "the session shows the new phone");
}

console.log("\nB. An unchanged email is omitted from the upstream payload");
{
  const before = await mockStats();
  const result = await request("/api/account", {
    method: "PUT",
    headers: jsonHeaders({ Cookie: cookies }),
    body: JSON.stringify({
      name: "FreshCart Second Name",
      email: profile.email,
      phone: profile.phone,
    }),
  });

  assert(result.response.status === 200, "an unchanged email still updates");
  const after = await mockStats();
  assert(
    after.profileUpdates === before.profileUpdates + 1,
    "the profile update reaches upstream once",
  );
  assert(
    !Object.prototype.hasOwnProperty.call(
      after.lastProfilePayload ?? {},
      "email",
    ),
    "an unchanged email is omitted from the upstream payload",
  );
  assert(
    after.lastProfilePayload?.name === "FreshCart Second Name",
    "the changed fields are still sent",
  );
  assert(result.body.user.email === profile.email, "the email is preserved");

  // Prove the workaround is required: the mock rejects a direct unchanged email.
  const direct = await fetch(`${MOCK}/api/v1/users/updateMe/`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", token },
    body: JSON.stringify({ email: profile.email }),
  });
  assert(
    direct.status === 400,
    "the synthetic upstream rejects an unchanged email when it is sent directly",
  );

  profile.name = "FreshCart Second Name";
  cookies = withRefreshedHint(cookies, result.response);
}

console.log("\nC. Invalid profile input is rejected before any upstream call");
{
  const before = await mockStats();
  const cases = [
    { body: { name: "x" }, field: "name" },
    { body: { name: "Valid Name", email: "not-an-email" }, field: "email" },
    { body: { name: "Valid Name", phone: "abc" }, field: "phone" },
    { body: {}, field: "form" },
  ];

  for (const testCase of cases) {
    const result = await request("/api/account", {
      method: "PUT",
      headers: jsonHeaders({ Cookie: cookies }),
      body: JSON.stringify(testCase.body),
    });
    assert(
      result.response.status === 400,
      `invalid profile input is rejected (${JSON.stringify(testCase.body)})`,
    );
    assert(
      result.body.code === "validation_error",
      "invalid profile input reports a validation error",
    );
    assert(
      Boolean(result.body.fieldErrors?.[testCase.field]),
      `the ${testCase.field} field is highlighted`,
    );
  }

  const after = await mockStats();
  assert(
    after.profileUpdates === before.profileUpdates,
    "invalid input never reaches the upstream profile endpoint",
  );
}

console.log("\nD. A profile upstream failure is safe");
{
  await configure({ profileStatus: 500 });
  const result = await request("/api/account", {
    method: "PUT",
    headers: jsonHeaders({ Cookie: cookies }),
    body: JSON.stringify({ name: "Should Not Persist" }),
  });

  assert(
    result.response.status === 502,
    `an upstream profile failure is a 502 (got ${result.response.status})`,
  );
  const serialized = JSON.stringify(result.body);
  assert(
    !/synthetic profile failure/i.test(serialized),
    "the raw upstream message is not exposed",
  );
  assertNoSecrets(serialized, "profile failure", [token]);
  await configure({ profileStatus: 0 });
}

console.log("\nE. The display hint never overrides identity or role");
{
  const other = await registerAccount(uniqueAccount());
  const forgedHint = {
    id: other.id,
    name: "Forged Display Name",
    role: "admin",
    email: "forged@example.com",
    phone: "01011112222",
  };
  const forgedCookies = `fc_token=${token}; fc_user=${encodeURIComponent(
    JSON.stringify(forgedHint),
  )}`;

  const session = await request("/api/auth/session", {
    headers: { Cookie: forgedCookies },
  });
  assert(session.response.status === 200, "a mismatched hint still resolves the token");
  assert(session.body.user?.id === userId, "identity comes from the verified token");
  assert(
    session.body.user?.name === profile.name,
    "a mismatched hint cannot change the display name",
  );
  assert(
    session.body.user?.role === "user",
    "a mismatched hint cannot change the role",
  );
  assert(
    session.body.user?.email === undefined,
    "a mismatched hint cannot supply email",
  );
  assert(
    session.body.user?.phone === undefined,
    "a mismatched hint cannot supply phone",
  );

  const matchingHint = {
    id: userId,
    name: "Hint Display Name",
    role: "admin",
    email: "hint@example.com",
    phone: "01099998888",
  };
  const matchingCookies = `fc_token=${token}; fc_user=${encodeURIComponent(
    JSON.stringify(matchingHint),
  )}`;
  const matched = await request("/api/auth/session", {
    headers: { Cookie: matchingCookies },
  });
  assert(matched.body.user?.id === userId, "a matching hint keeps the verified id");
  assert(
    matched.body.user?.name === "Hint Display Name",
    "a matching hint may override the display name",
  );
  assert(
    matched.body.user?.role === "user",
    "the verified token role always wins over the hint role",
  );
  assert(
    matched.body.user?.email === "hint@example.com",
    "a matching hint may supply display email",
  );
  assert(
    matched.body.user?.phone === "01099998888",
    "a matching hint may supply display phone",
  );
}

console.log("\nF. A successful password change applies the replacement session");
const newPassword = `${account.password}X`;
{
  const oldToken = token;
  const result = await request("/api/auth/change-password", {
    method: "PUT",
    headers: jsonHeaders({ Cookie: cookies }),
    body: JSON.stringify({
      currentPassword: account.password,
      password: newPassword,
      rePassword: newPassword,
    }),
  });

  assert(
    result.response.status === 200,
    `password change succeeds (got ${result.response.status})`,
  );
  assert(
    /no-store/i.test(result.response.headers.get("cache-control") ?? ""),
    "the password response is not publicly cacheable",
  );

  const serialized = JSON.stringify(result.body);
  assertNoSecrets(serialized, "password response", [
    account.password,
    newPassword,
  ]);

  const replacement = cookieHeader(result.response);
  const replacementToken = cookieValue(replacement, "fc_token");
  assert(Boolean(replacementToken), "password change sets a replacement token");
  assert(
    replacementToken !== oldToken,
    "the replacement token differs from the old token",
  );
  assert(
    !serialized.includes(replacementToken),
    "the replacement JWT is never returned in the response body",
  );

  cookies = replacement;
  const session = await request("/api/auth/session", {
    headers: { Cookie: cookies },
  });
  assert(session.body.user?.id === userId, "the new session restores the user");
  assert(
    session.body.user?.email === profile.email,
    "the new session restores the display email",
  );

  // Documented limitation: the upstream has no JWT revocation endpoint.
  const oldSession = await request("/api/auth/session", {
    headers: { Cookie: `fc_token=${oldToken}` },
  });
  assert(
    oldSession.response.status === 200 && oldSession.body.user?.id === userId,
    "the old token remains valid until it expires (no revocation endpoint)",
  );

  const oldLogin = await request("/api/auth/login", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({
      email: profile.email,
      password: account.password,
    }),
  });
  assert(oldLogin.response.status === 401, "the old password no longer works");

  const newLogin = await request("/api/auth/login", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({ email: profile.email, password: newPassword }),
  });
  assert(newLogin.response.status === 200, "the new password works");

  const stats = await mockStats();
  assert(
    stats.passwordChanges === 1,
    "the password change reached upstream exactly once",
  );
}

console.log("\nG. An incorrect current password is rejected safely");
{
  const before = await mockStats();
  const result = await request("/api/auth/change-password", {
    method: "PUT",
    headers: jsonHeaders({ Cookie: cookies }),
    body: JSON.stringify({
      currentPassword: "definitely-not-the-password",
      password: `${newPassword}Y`,
      rePassword: `${newPassword}Y`,
    }),
  });

  assert(
    result.response.status === 400,
    `an incorrect current password is rejected (got ${result.response.status})`,
  );
  assert(
    /current password/i.test(result.body.message ?? ""),
    "the error explains the incorrect current password",
  );
  assertNoSecrets(JSON.stringify(result.body), "incorrect-password response");
  assert(
    result.response.headers
      .getSetCookie()
      .every((cookie) => !cookie.startsWith("fc_token=")),
    "no replacement token is issued on failure",
  );

  const after = await mockStats();
  assert(
    after.passwordChanges === before.passwordChanges,
    "a rejected current password does not change the password",
  );
}

console.log("\nH. Password boundaries and confirmation are validated");
{
  const before = await mockStats();
  const cases = [
    { password: "short", rePassword: "short", field: "password" },
    {
      password: "a".repeat(73),
      rePassword: "a".repeat(73),
      field: "password",
    },
    {
      password: "lowercase1!",
      rePassword: "lowercase1!",
      field: "password",
    },
    {
      password: "UPPERCASE1!",
      rePassword: "UPPERCASE1!",
      field: "password",
    },
    {
      password: "Uppercase!",
      rePassword: "Uppercase!",
      field: "password",
    },
    {
      password: "Uppercase1",
      rePassword: "Uppercase1",
      field: "password",
    },
    {
      password: `${newPassword}Z`,
      rePassword: `${newPassword}W`,
      field: "rePassword",
    },
  ];

  for (const testCase of cases) {
    const result = await request("/api/auth/change-password", {
      method: "PUT",
      headers: jsonHeaders({ Cookie: cookies }),
      body: JSON.stringify({
        currentPassword: newPassword,
        password: testCase.password,
        rePassword: testCase.rePassword,
      }),
    });
    assert(
      result.response.status === 400,
      `an invalid new password is rejected (${testCase.field})`,
    );
    assert(
      result.body.code === "validation_error",
      "the invalid password reports a validation error",
    );
    assert(
      Boolean(result.body.fieldErrors?.[testCase.field]),
      `the ${testCase.field} field is highlighted`,
    );
    assertNoSecrets(JSON.stringify(result.body), "password validation response", [
      newPassword,
      testCase.password,
    ]);
  }

  const after = await mockStats();
  assert(
    after.passwordChanges === before.passwordChanges,
    "invalid passwords never reach the upstream change endpoint",
  );
}

console.log("\nI. A password upstream failure is safe");
{
  await configure({ passwordStatus: 500 });
  const result = await request("/api/auth/change-password", {
    method: "PUT",
    headers: jsonHeaders({ Cookie: cookies }),
    body: JSON.stringify({
      currentPassword: newPassword,
      password: `${newPassword}Z`,
      rePassword: `${newPassword}Z`,
    }),
  });

  assert(
    result.response.status === 502,
    `an upstream password failure is a 502 (got ${result.response.status})`,
  );
  const serialized = JSON.stringify(result.body);
  assert(
    !/synthetic password failure/i.test(serialized),
    "the raw upstream password message is not exposed",
  );
  assertNoSecrets(serialized, "password failure", [newPassword]);
  await configure({ passwordStatus: 0 });

  const stats = await mockStats();
  assert(
    stats.passwordChanges === 1,
    "a failed upstream call does not count as a password change",
  );
}

console.log("\nJ. The display hint never stores the JWT");
{
  const hint = JSON.parse(cookieValue(cookies, "fc_user"));
  assert(hint.id === userId, "the hint is associated with the verified user id");
  assert(
    !JSON.stringify(hint).includes(cookieValue(cookies, "fc_token")),
    "the hint never contains the JWT",
  );
}

console.log("\nK. Source contracts: no password or token logging");
{
  const guarded = [
    "src/app/api/account/route.ts",
    "src/app/api/auth/change-password/route.ts",
    "src/lib/auth/session.ts",
    "src/lib/auth/establish.ts",
    "src/lib/api/auth.ts",
  ];

  for (const file of guarded) {
    const source = readFileSync(path.join(ROOT, file), "utf8");
    assert(
      !/console\.(log|warn|error)\([^)]*(password|token|body)/i.test(source),
      `${file} never logs passwords, tokens, or request bodies`,
    );
  }

  for (const file of [
    "src/app/api/account/route.ts",
    "src/app/api/auth/change-password/route.ts",
  ]) {
    const source = readFileSync(path.join(ROOT, file), "utf8");
    assert(
      source.includes("handleRouteError"),
      `${file} routes failures through the safe error handler`,
    );
  }

  const bff = readFileSync(path.join(ROOT, "src/lib/api/bff.ts"), "utf8");
  assert(
    bff.includes("toSafeLog(error)"),
    "unhandled BFF errors are logged through the safe redactor",
  );
}

console.log("\nAll profile and password tests passed.");
