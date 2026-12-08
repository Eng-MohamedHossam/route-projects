import { randomUUID } from "node:crypto";

export const BASE = process.env.BASE_URL ?? "http://localhost:3000";
export const ORIGIN = process.env.TEST_ORIGIN ?? BASE;

export function assert(condition, message) {
  if (!condition) throw new Error(`ASSERT FAILED: ${message}`);
  console.log(`  ok  ${message}`);
}

export async function waitForServer(base = BASE, timeoutMs = 90_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(`${base}/api/health`);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Server at ${base} did not become ready`);
}

export async function request(path, init) {
  const response = await fetch(`${BASE}${path}`, init);
  const text = await response.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { response, body };
}

export function cookieHeader(response) {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .filter((pair) => pair.startsWith("fc_"))
    .join("; ");
}

export function jsonHeaders(extra = {}) {
  return {
    "Content-Type": "application/json",
    Origin: ORIGIN,
    ...extra,
  };
}

/**
 * Creates a fresh account for this run. Tests never depend on an account or
 * password that already exists upstream.
 */
export function uniqueAccount() {
  const id = randomUUID().replace(/-/g, "").slice(0, 12);
  return {
    name: "FreshCart Test User",
    email: `freshcart.test.${Date.now()}.${id}@example.com`,
    password: `Fc${id.slice(0, 8)}9aA!`,
    phone: `010${String(Date.now()).slice(-8)}`,
  };
}

export async function registerAccount(account) {
  const { response, body } = await request("/api/auth/register", {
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
    response.status === 201,
    `registration succeeds (got ${response.status})`,
  );
  assert(body.user?.email === account.email, "registration returns the user");

  return {
    response,
    body,
    cookies: cookieHeader(response),
    id: body.user?._id ?? body.user?.id,
  };
}
