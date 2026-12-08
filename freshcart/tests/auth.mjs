import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  BASE,
  ORIGIN,
  assert,
  cookieHeader,
  jsonHeaders,
  registerAccount,
  request,
  uniqueAccount,
  waitForServer,
} from "./lib.mjs";

await waitForServer();

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function setCookies(response) {
  return response.headers.getSetCookie?.() ?? [];
}

function cookieValue(cookies, name) {
  const entry = cookies.find((cookie) => cookie.startsWith(`${name}=`));
  return entry ? entry.split(";")[0].slice(name.length + 1) : null;
}

function jwtPattern(value) {
  return /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value);
}

function get(pathname, cookie) {
  return fetch(`${BASE}${pathname}`, {
    redirect: "manual",
    headers: cookie ? { Cookie: cookie } : {},
  });
}

function redirectLocation(response) {
  const location = response.headers.get("location");
  return location ? new URL(location, BASE) : null;
}

function base64url(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

/** A syntactically valid JWT whose signature and expiry are both invalid. */
function expiredToken() {
  return [
    base64url({ alg: "HS256", typ: "JWT" }),
    base64url({
      id: "000000000000000000000000",
      name: "Expired User",
      iat: 1,
      exp: 1,
    }),
    "invalid-signature",
  ].join(".");
}

console.log("\nA. Authentication pages render for signed-out visitors");
{
  const pages = [
    {
      path: "/login",
      marker: "Sign in to FreshCart",
      fields: ['name="email"', 'name="password"'],
    },
    {
      path: "/register",
      marker: "Create your account",
      fields: ['name="name"', 'name="phone"', 'name="rePassword"'],
    },
    {
      path: "/forgot-password",
      marker: "Forgot your password?",
      fields: ['name="email"'],
    },
    {
      path: "/reset-password",
      marker: "Reset your password",
      fields: ['name="resetCode"'],
    },
  ];

  for (const page of pages) {
    const response = await get(page.path);
    const html = await response.text();
    assert(response.status === 200, `${page.path} renders (got ${response.status})`);
    assert(html.includes(page.marker), `${page.path} shows its heading`);
    for (const field of page.fields) {
      assert(html.includes(field), `${page.path} includes ${field}`);
    }
    assert(
      html.includes("Back to store"),
      `${page.path} shows the minimal authentication header`,
    );
    assert(
      !html.includes('aria-label="Open menu"'),
      `${page.path} hides the storefront mobile navigation`,
    );
    assert(
      !html.includes("Search products"),
      `${page.path} hides the storefront search`,
    );
    assert(
      !html.includes(
        "Thoughtfully picked essentials from the full Route catalogue.",
      ),
      `${page.path} hides the storefront announcement bar`,
    );
    assert(
      !html.includes("Open account menu"),
      `${page.path} hides the storefront account menu`,
    );
    assert(!html.includes("fc_token="), `${page.path} does not expose the token cookie`);
  }
}

console.log("\nB. Registration validation");
{
  const invalid = await request("/api/auth/register", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({ email: "not-an-email" }),
  });

  assert(
    invalid.response.status === 400,
    `invalid registration returns 400 (got ${invalid.response.status})`,
  );
  assert(
    invalid.body.code === "validation_error",
    "invalid registration reports a validation error",
  );
  assert(
    Boolean(invalid.body.fieldErrors?.email) &&
      Boolean(invalid.body.fieldErrors?.name) &&
      Boolean(invalid.body.fieldErrors?.password),
    "invalid registration returns field errors",
  );
  assert(
    setCookies(invalid.response).every(
      (cookie) => !cookie.startsWith("fc_token="),
    ),
    "invalid registration issues no session cookie",
  );

  const mismatch = await request("/api/auth/register", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({
      name: "FreshCart Test User",
      email: `freshcart.mismatch.${Date.now()}@example.com`,
      phone: "01012345678",
      password: "Password123!",
      rePassword: "Different123!",
    }),
  });

  assert(
    mismatch.response.status === 400,
    "mismatched passwords are rejected",
  );
  assert(
    Boolean(mismatch.body.fieldErrors?.rePassword),
    "mismatched passwords return a rePassword error",
  );

  const invalidPhones = [
    "0101234567",
    "010123456789",
    "+201012345678",
    "010 1234 5678",
    "010-1234-5678",
    "0101234567a",
    " 01012345678 ",
  ];

  for (const phone of invalidPhones) {
    const result = await request("/api/auth/register", {
      method: "POST",
      headers: jsonHeaders(),
      body: JSON.stringify({
        name: "FreshCart Test User",
        email: `freshcart.phone.${Date.now()}@example.com`,
        phone,
        password: "StrongPass1!",
        rePassword: "StrongPass1!",
      }),
    });

    assert(
      result.response.status === 400,
      `an invalid registration phone is rejected (${JSON.stringify(phone)})`,
    );
    assert(
      result.body.code === "validation_error" &&
        Boolean(result.body.fieldErrors?.phone),
      "the registration phone field is highlighted",
    );
  }

  const weakPasswords = [
    "password1!",
    "PASSWORD1!",
    "Password!!",
    "Password1",
  ];

  for (const password of weakPasswords) {
    const result = await request("/api/auth/register", {
      method: "POST",
      headers: jsonHeaders(),
      body: JSON.stringify({
        name: "FreshCart Test User",
        email: `freshcart.password.${Date.now()}@example.com`,
        phone: "01012345678",
        password,
        rePassword: password,
      }),
    });

    assert(
      result.response.status === 400,
      `a weak registration password is rejected (${JSON.stringify(password)})`,
    );
    assert(
      result.body.code === "validation_error" &&
        Boolean(result.body.fieldErrors?.password),
      "the registration password field is highlighted",
    );
  }
}

console.log("\nC. Registration success, cookies, and session restoration");
const account = uniqueAccount();
const registered = await registerAccount(account);
const registeredCookies = registered.cookies;
const registeredToken = cookieValue(
  setCookies(registered.response),
  "fc_token",
);

assert(
  !("token" in registered.body),
  "registration response does not include the JWT",
);
assert(
  jwtPattern(registeredToken ?? ""),
  "registration sets an HttpOnly session cookie",
);
{
  const cookies = setCookies(registered.response);
  const tokenCookie = cookies.find((cookie) => cookie.startsWith("fc_token="));
  const hintCookie = cookies.find((cookie) => cookie.startsWith("fc_user="));

  assert(Boolean(tokenCookie), "registration sets fc_token");
  assert(
    /HttpOnly/i.test(tokenCookie) &&
      /SameSite=Lax/i.test(tokenCookie) &&
      /Path=\//i.test(tokenCookie) &&
      /Max-Age=\d+/i.test(tokenCookie),
    "fc_token is HttpOnly, SameSite=Lax, path-scoped, and persistent",
  );
  assert(/Secure/i.test(tokenCookie), "fc_token is Secure in production");
  assert(Boolean(hintCookie), "registration sets the display hint cookie");

  const hint = JSON.parse(decodeURIComponent(cookieValue(cookies, "fc_user")));
  assert(hint.email === account.email, "display hint stores the email");
  assert(!("token" in hint), "display hint never stores the JWT");
  assert(
    !JSON.stringify(hint).includes(registeredToken),
    "display hint never contains the JWT value",
  );
}

{
  const session = await request("/api/auth/session", {
    headers: { Cookie: registeredCookies },
  });
  assert(session.response.status === 200, "session restoration returns 200");
  assert(
    session.body.user?.email === account.email,
    "session restoration returns the registered user",
  );
  assert(
    !("token" in session.body) &&
      !JSON.stringify(session.body).includes(registeredToken),
    "session response never exposes the JWT",
  );

  const accountPage = await get("/account", registeredCookies);
  const accountHtml = await accountPage.text();
  assert(accountPage.status === 200, "account page renders for a valid session");
  assert(
    accountHtml.includes('aria-label="Open menu"') &&
      accountHtml.includes("Search products"),
    "account page keeps the full storefront navigation",
  );
  assert(accountHtml.includes("Profile details"), "account page shows profile details");
  assert(accountHtml.includes("Change password"), "account page shows password settings");
  assert(
    accountHtml.includes(account.name),
    "account page shows the restored user name",
  );
  assert(
    !accountHtml.includes(registeredToken ?? ""),
    "account HTML never contains the JWT value",
  );
  assert(!accountHtml.includes("fc_token="), "account HTML never contains the token cookie");

  const home = await get("/", registeredCookies);
  const homeHtml = await home.text();
  assert(home.status === 200, "homepage renders for a signed-in user");
  assert(
    homeHtml.includes('aria-label="Open menu"') &&
      homeHtml.includes("Search products"),
    "homepage keeps the full storefront navigation",
  );
  assert(
    homeHtml.includes(account.name),
    "session-aware header shows the signed-in name",
  );
}

console.log("\nD. Duplicate registration is handled as an API failure");
{
  const duplicate = await request("/api/auth/register", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({
      name: account.name,
      email: account.email,
      password: account.password,
      rePassword: account.password,
      phone: account.phone,
    }),
  });

  assert(
    duplicate.response.status === 400 || duplicate.response.status === 409,
    `duplicate registration fails (got ${duplicate.response.status})`,
  );
  assert(
    typeof duplicate.body.message === "string" &&
      duplicate.body.message.length > 0,
    "duplicate registration returns a safe message",
  );
  assert(
    setCookies(duplicate.response).every(
      (cookie) => !cookie.startsWith("fc_token="),
    ),
    "duplicate registration issues no session cookie",
  );
}

console.log("\nE. Login success and failure");
{
  const wrong = await request("/api/auth/login", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({
      email: account.email,
      password: `${account.password}-wrong`,
    }),
  });

  assert(wrong.response.status === 401, `wrong password returns 401 (got ${wrong.response.status})`);
  assert(
    typeof wrong.body.message === "string" && wrong.body.message.length > 0,
    "login failure returns a safe message",
  );
  assert(
    setCookies(wrong.response).every(
      (cookie) => !cookie.startsWith("fc_token="),
    ),
    "failed login issues no session cookie",
  );

  const login = await request("/api/auth/login", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({ email: account.email, password: account.password }),
  });
  const loginCookies = cookieHeader(login.response);
  const loginToken = cookieValue(setCookies(login.response), "fc_token");

  assert(login.response.status === 200, "login succeeds with valid credentials");
  assert(login.body.user?.email === account.email, "login returns the user");
  assert(!("token" in login.body), "login response does not include the JWT");
  assert(Boolean(loginCookies), "login sets session cookies");
  assert(
    jwtPattern(loginToken ?? ""),
    "login sets an HttpOnly JWT cookie",
  );
  assert(
    !JSON.stringify(login.body).includes(loginToken),
    "login response never exposes the JWT",
  );

  const restored = await request("/api/auth/session", {
    headers: { Cookie: loginCookies },
  });
  assert(
    restored.body.user?.email === account.email,
    "a fresh login restores the session",
  );
}

console.log("\nF. Protected routes and authentication redirects");
{
  const anonymous = await get("/account");
  const anonymousRedirect = redirectLocation(anonymous);
  assert(
    anonymous.status === 307 || anonymous.status === 308,
    `anonymous /account redirects (got ${anonymous.status})`,
  );
  assert(
    anonymousRedirect?.pathname === "/login",
    "anonymous /account redirects to /login",
  );
  assert(
    anonymousRedirect?.searchParams.get("next") === "/account",
    "anonymous redirect preserves the requested account path",
  );

  const invalid = await get("/account", "fc_token=not-a-real-token");
  const invalidRedirect = redirectLocation(invalid);
  assert(
    invalid.status === 307 || invalid.status === 308,
    "invalid session redirects from /account",
  );
  assert(
    invalidRedirect?.pathname === "/login",
    "invalid session redirects to /login",
  );

  const expired = await get("/account", `fc_token=${expiredToken()}`);
  const expiredRedirect = redirectLocation(expired);
  assert(
    expired.status === 307 || expired.status === 308,
    "expired session redirects from /account",
  );
  assert(
    expiredRedirect?.pathname === "/login",
    "expired session redirects to /login",
  );

  const loginPage = await get("/login", registeredCookies);
  const loginRedirect = redirectLocation(loginPage);
  assert(
    loginPage.status === 307 || loginPage.status === 308,
    "signed-in users are redirected away from /login",
  );
  assert(
    loginRedirect?.pathname === "/account",
    "signed-in /login redirects to /account",
  );

  const registerPage = await get("/register", registeredCookies);
  assert(
    registerPage.status === 307 || registerPage.status === 308,
    "signed-in users are redirected away from /register",
  );

  for (const next of [
    "https://evil.example/steal",
    "//evil.example/steal",
    "/login",
  ]) {
    const guarded = await get(
      `/login?next=${encodeURIComponent(next)}`,
      registeredCookies,
    );
    const guardedRedirect = redirectLocation(guarded);
    assert(
      guardedRedirect?.origin === BASE &&
        guardedRedirect?.pathname === "/account",
      `unsafe next value ${next} is normalised to /account`,
    );
  }

  const safeNext = await get(
    `/login?next=${encodeURIComponent("/account#password")}`,
    registeredCookies,
  );
  const safeRedirect = redirectLocation(safeNext);
  assert(
    safeRedirect?.pathname === "/account" &&
      safeRedirect?.hash === "#password",
    "safe relative next values are preserved",
  );
}

console.log("\nG. Expired and invalid sessions are cleared");
{
  for (const [label, token] of [
    ["invalid token", "not-a-real-token"],
    ["expired token", expiredToken()],
  ]) {
    const session = await request("/api/auth/session", {
      headers: { Cookie: `fc_token=${token}` },
    });
    assert(
      session.response.status === 200 && session.body.user === null,
      `${label} does not authenticate`,
    );
    assert(
      setCookies(session.response).some(
        (cookie) =>
          cookie.startsWith("fc_token=") && /Max-Age=0/i.test(cookie),
      ),
      `${label} clears the session cookie`,
    );
  }
}

console.log("\nH. Change-password authentication and success");
{
  const unauthenticated = await request("/api/auth/change-password", {
    method: "PUT",
    headers: jsonHeaders(),
    body: JSON.stringify({
      currentPassword: account.password,
      password: `${account.password}N`,
      rePassword: `${account.password}N`,
    }),
  });
  assert(
    unauthenticated.response.status === 401,
    `change password requires a session (got ${unauthenticated.response.status})`,
  );

  const wrongCurrent = await request("/api/auth/change-password", {
    method: "PUT",
    headers: jsonHeaders({ Cookie: registeredCookies }),
    body: JSON.stringify({
      currentPassword: `${account.password}-wrong`,
      password: `${account.password}N`,
      rePassword: `${account.password}N`,
    }),
  });
  assert(
    wrongCurrent.response.status === 400 || wrongCurrent.response.status === 401,
    `wrong current password is rejected (got ${wrongCurrent.response.status})`,
  );
  assert(
    typeof wrongCurrent.body.message === "string" &&
      wrongCurrent.body.message.length > 0,
    "wrong current password returns a safe message",
  );

  const mismatch = await request("/api/auth/change-password", {
    method: "PUT",
    headers: jsonHeaders({ Cookie: registeredCookies }),
    body: JSON.stringify({
      currentPassword: account.password,
      password: `${account.password}N`,
      rePassword: `${account.password}M`,
    }),
  });
  assert(mismatch.response.status === 400, "password confirmation mismatch is rejected");

  const newPassword = `${account.password}N`;
  const changed = await request("/api/auth/change-password", {
    method: "PUT",
    headers: jsonHeaders({ Cookie: registeredCookies }),
    body: JSON.stringify({
      currentPassword: account.password,
      password: newPassword,
      rePassword: newPassword,
    }),
  });
  assert(changed.response.status === 200, "password change succeeds");
  assert(
    !("token" in changed.body) &&
      !JSON.stringify(changed.body).includes(
        cookieValue(setCookies(changed.response), "fc_token") ?? "",
      ),
    "password change never exposes the replacement JWT",
  );

  const changedCookies = cookieHeader(changed.response);
  assert(Boolean(changedCookies), "password change sets a replacement session");

  const restored = await request("/api/auth/session", {
    headers: { Cookie: changedCookies },
  });
  assert(
    restored.body.user?.email === account.email,
    "replacement session restores the account",
  );

  const oldLogin = await request("/api/auth/login", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({ email: account.email, password: account.password }),
  });
  assert(oldLogin.response.status === 401, "the old password no longer works");

  const newLogin = await request("/api/auth/login", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({ email: account.email, password: newPassword }),
  });
  assert(newLogin.response.status === 200, "the new password works");
}

console.log("\nI. Logout clears the session");
{
  const lastLogin = await request("/api/auth/login", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({
      email: account.email,
      password: `${account.password}N`,
    }),
  });
  const lastLoginCookies = cookieHeader(lastLogin.response);

  const logout = await request("/api/auth/logout", {
    method: "POST",
    headers: { Origin: ORIGIN, Cookie: lastLoginCookies },
  });

  assert(logout.response.status === 200, "logout succeeds");
  const cookies = setCookies(logout.response);
  assert(
    cookies.some(
      (cookie) =>
        cookie.startsWith("fc_token=") && /Max-Age=0/i.test(cookie),
    ),
    "logout clears fc_token",
  );
  assert(
    cookies.some(
      (cookie) =>
        cookie.startsWith("fc_user=") && /Max-Age=0/i.test(cookie),
    ),
    "logout clears the display hint",
  );

  const session = await request("/api/auth/session");
  assert(session.body.user === null, "no session remains after logout");
}

console.log("\nJ. Password recovery is generic and validated");
{
  const unknownEmail = `freshcart.unknown.${Date.now()}@example.com`;

  const known = await request("/api/auth/forgot-password", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({ email: account.email }),
  });
  const unknown = await request("/api/auth/forgot-password", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({ email: unknownEmail }),
  });

  assert(
    known.response.status === 200 && unknown.response.status === 200,
    "forgot-password returns 200 for known and unknown emails",
  );
  assert(
    JSON.stringify(known.body) === JSON.stringify(unknown.body),
    "forgot-password responses are identical",
  );
  assert(
    !JSON.stringify(unknown.body).includes(unknownEmail),
    "forgot-password never echoes the submitted address",
  );

  const invalidEmail = await request("/api/auth/reset-password", {
    method: "PUT",
    headers: jsonHeaders(),
    body: JSON.stringify({ email: "not-an-email", newPassword: "short" }),
  });
  assert(invalidEmail.response.status === 400, "reset-password validates input");
  assert(
    Boolean(invalidEmail.body.fieldErrors?.email) &&
      Boolean(invalidEmail.body.fieldErrors?.newPassword),
    "reset-password returns field errors",
  );

  const knownReset = await request("/api/auth/reset-password", {
    method: "PUT",
    headers: jsonHeaders(),
    body: JSON.stringify({
      email: account.email,
      newPassword: "AnotherPass123!",
    }),
  });
  const unknownReset = await request("/api/auth/reset-password", {
    method: "PUT",
    headers: jsonHeaders(),
    body: JSON.stringify({
      email: unknownEmail,
      newPassword: "AnotherPass123!",
    }),
  });

  assert(
    knownReset.response.status === 400 && unknownReset.response.status === 400,
    "reset-password returns the same status for known and unknown emails",
  );
  assert(
    JSON.stringify(knownReset.body) === JSON.stringify(unknownReset.body),
    "reset-password responses are identical",
  );
  assert(
    /reset code/i.test(knownReset.body.message ?? ""),
    "reset-password reports a safe reset-code error",
  );

  const invalidCode = await request("/api/auth/verify-reset-code", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({ resetCode: "abc" }),
  });
  assert(
    invalidCode.response.status === 400 && Boolean(invalidCode.body.fieldErrors?.resetCode),
    "verify-reset-code validates the code format",
  );

  const wrongCode = await request("/api/auth/verify-reset-code", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({ resetCode: "000000" }),
  });
  assert(
    wrongCode.response.status === 400,
    `wrong reset codes are rejected (got ${wrongCode.response.status})`,
  );
}

console.log("\nK. No token storage or JWT exposure in client assets");
{
  const staticDir = path.join(ROOT, ".next", "static");
  const files = [];

  function walk(directory) {
    for (const entry of readdirSync(directory)) {
      const full = path.join(directory, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (entry.endsWith(".js")) files.push(full);
    }
  }

  walk(staticDir);
  assert(files.length > 0, "client bundles were built");

  const forbidden = ["fc_token", "localStorage.setItem", "sessionStorage.setItem", "document.cookie"];
  const violations = [];

  for (const file of files) {
    const source = readFileSync(file, "utf8");
    for (const marker of forbidden) {
      if (source.includes(marker)) {
        violations.push(`${path.relative(ROOT, file)} contains ${marker}`);
      }
    }
  }

  assert(violations.length === 0, "client bundles contain no token storage helpers");

  const accountPage = await get(
    "/account",
    cookieHeader(
      (
        await request("/api/auth/login", {
          method: "POST",
          headers: jsonHeaders(),
          body: JSON.stringify({
            email: account.email,
            password: `${account.password}N`,
          }),
        })
      ).response,
    ),
  );
  const html = await accountPage.text();
  assert(
    !/\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\b/.test(html),
    "rendered account HTML contains no JWT-shaped value",
  );
}

console.log("\nAll authentication tests passed.");
