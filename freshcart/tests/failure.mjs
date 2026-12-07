import { assert } from "./lib.mjs";

const BASE = process.env.BASE_URL;
if (!BASE) throw new Error("BASE_URL is required for the failure suite");

async function waitForPage(path, timeoutMs = 90_000) {
  const started = Date.now();

  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(`${BASE}${path}`);
      if (response.status === 200) return;
    } catch {
      // The server is still starting.
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error(`Failure-mode server did not become ready at ${BASE}${path}`);
}

await waitForPage("/products");

const pages = [
  { path: "/products", label: "products" },
  { path: "/categories", label: "categories" },
  { path: "/brands", label: "brands" },
  { path: "/products/000000000000000000000000", label: "product detail" },
  { path: "/categories/000000000000000000000000", label: "category detail" },
  { path: "/brands/000000000000000000000000", label: "brand detail" },
];

for (const page of pages) {
  const response = await fetch(`${BASE}${page.path}`);
  const html = await response.text();

  assert(
    response.status === 200,
    `${page.label} returns 200 when the upstream API is unreachable (got ${response.status})`,
  );
  assert(
    response.status !== 404,
    `${page.label} is not a false 404 when the catalogue is unavailable`,
  );
  assert(
    /taking a moment|couldn't reach the store service|We couldn't reach/i.test(
      html,
    ),
    `${page.label} renders a graceful error state`,
  );
  assert(
    !/Application error|Internal Server Error/i.test(html),
    `${page.label} does not crash the page`,
  );
}

console.log("\nAll failure-mode tests passed.");
