import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { assert, BASE, request } from "./lib.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const BOT_UA = "Twitterbot/1.0";
const MISSING_ID = "000000000000000000000000";

function get(pathname, headers = {}) {
  return fetch(`${BASE}${pathname}`, {
    headers: {
      "User-Agent": CHROME_UA,
      ...headers,
    },
  });
}

const products = await request("/api/products?limit=1");
const categories = await request("/api/categories");
const brands = await request("/api/brands");

const product = products.body.data?.[0];
const category = categories.body.data?.[0];
const brand = brands.body.data?.[0];

assert(Boolean(product), "a real product is available for the HTTP checks");
assert(Boolean(category), "a real category is available for the HTTP checks");
assert(Boolean(brand), "a real brand is available for the HTTP checks");

console.log("\n1. Detail HTTP status codes (production build)");

const statusCases = [
  { label: "valid product", path: `/products/${product._id}`, expected: 200 },
  { label: "invalid product", path: `/products/${MISSING_ID}`, expected: 404 },
  {
    label: "valid category",
    path: `/categories/${category._id}`,
    expected: 200,
  },
  {
    label: "invalid category",
    path: `/categories/${MISSING_ID}`,
    expected: 404,
  },
  { label: "valid brand", path: `/brands/${brand._id}`, expected: 200 },
  { label: "invalid brand", path: `/brands/${MISSING_ID}`, expected: 404 },
];

for (const item of statusCases) {
  const response = await get(item.path);
  await response.text();
  assert(
    response.status === item.expected,
    `${item.label} returns ${item.expected} (got ${response.status})`,
  );
}

console.log("\n2. Streaming metadata stays enabled for normal browsers");

const configSource = readFileSync(path.join(ROOT, "next.config.ts"), "utf8");
assert(
  !configSource.includes("htmlLimitedBots"),
  "next.config.ts does not override htmlLimitedBots",
);

const require = createRequire(import.meta.url);
const { shouldServeStreamingMetadata } = require(
  "next/dist/server/lib/streaming-metadata.js",
);

assert(
  shouldServeStreamingMetadata(CHROME_UA, undefined) === true,
  "a normal browser receives streaming metadata",
);
assert(
  shouldServeStreamingMetadata(BOT_UA, undefined) === false,
  "a known HTML-limited bot receives blocking metadata",
);

console.log("\n3. Product reviews stream through their Suspense boundary");

const started = Date.now();
const detail = await get(`/products/${product._id}`, {
  "Accept-Encoding": "identity",
});
assert(detail.status === 200, "streaming product detail returns 200");

const reader = detail.body.getReader();
const decoder = new TextDecoder();
const chunks = [];
let html = "";
let index = 0;

while (true) {
  const { done, value } = await reader.read();
  if (done) break;

  const text = decoder.decode(value, { stream: true });
  html += text;
  chunks.push({ index: index++, at: Date.now() - started, text });
}

assert(chunks.length > 1, "product detail is delivered in more than one chunk");
assert(
  chunks[0].text.includes('aria-label="Loading reviews"'),
  "the first chunk contains the reviews Suspense fallback",
);
assert(
  !chunks[0].text.includes("What shoppers are saying"),
  "the first chunk does not contain the resolved reviews",
);

const reviewsChunk = chunks.find((chunk) =>
  chunk.text.includes("What shoppers are saying"),
);
assert(Boolean(reviewsChunk), "the resolved reviews are streamed");
assert(
  reviewsChunk.index > 0,
  "reviews arrive in a later chunk than the initial shell",
);
assert(html.includes('id="reviews"'), "the final HTML contains the reviews section");

console.log("\nAll catalog HTTP regression tests passed.");
