import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createMockUpstream } from "./mock-upstream.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NEXT_BIN = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
const TSC_BIN = path.join(ROOT, "node_modules", "typescript", "bin", "tsc");
const TMP_DIR = path.join(ROOT, "tests", ".tmp");
const BUILD_STAMP = path.join(ROOT, ".next", "test-build-stamp.json");
const FORCE_BUILD = process.argv.includes("--build");
// Test modes (the runner is otherwise the full live suite):
// - `--synthetic-only`: pure/unit suites plus mock-upstream suites; never talks
//   to the live upstream or creates accounts, cart changes, COD orders, or
//   Stripe sessions. This is the default `npm test`.
// - `--live-account-only`: live auth/security/address suites with disposable
//   accounts; no cart, checkout, Stripe, or COD mutations.
// - no mode flag: the full suite, which also creates live cart/wishlist
//   mutations, COD order records, and Stripe Checkout Sessions.
// Add `--build` to force a fresh production build for any mode.
const SYNTHETIC_ONLY = process.argv.includes("--synthetic-only");
const LIVE_ACCOUNT_ONLY = process.argv.includes("--live-account-only");

/* -------------------------------------------------------------------------- */
/* Build freshness                                                            */
/* -------------------------------------------------------------------------- */

// The build stamp avoids rebuilding on every run. The fingerprint covers the
// configuration and everything under `src/`, plus public env values baked into
// production builds, so a stale `.next` can never be tested against new source.
const FINGERPRINT_FILES = [
  "next.config.ts",
  "next-env.d.ts",
  "tsconfig.json",
  "package.json",
  "package-lock.json",
  "postcss.config.mjs",
  "eslint.config.mjs",
  "src/proxy.ts",
];

const FINGERPRINT_DIRS = ["src", "public"];
const ROOT_ENTRY_PATTERN = /^(instrumentation|middleware)\.[cm]?[jt]sx?$/;
const ENV_FILE_PATTERN = /^\.env(\..+)?$/;

function listFiles(directory) {
  const files = [];
  if (!existsSync(directory)) return files;

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...listFiles(full));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }

  return files;
}

function buildFingerprint() {
  const files = new Set();

  for (const name of FINGERPRINT_FILES) {
    const full = path.join(ROOT, name);
    if (existsSync(full) && statSync(full).isFile()) files.add(full);
  }

  for (const directory of FINGERPRINT_DIRS) {
    for (const file of listFiles(path.join(ROOT, directory))) {
      files.add(file);
    }
  }

  for (const entry of readdirSync(ROOT, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    if (ROOT_ENTRY_PATTERN.test(entry.name) || ENV_FILE_PATTERN.test(entry.name)) {
      files.add(path.join(ROOT, entry.name));
    }
  }

  const hash = createHash("sha256");

  for (const file of [...files].sort()) {
    hash.update(path.relative(ROOT, file).replaceAll("\\", "/"));
    hash.update("\0");
    hash.update(readFileSync(file));
    hash.update("\0");
  }

  // Next builds are production builds; include the public values baked in.
  const buildEnv = [
    "NODE_ENV=production",
    ...Object.keys(process.env)
      .filter((key) => key.startsWith("NEXT_PUBLIC_"))
      .sort()
      .map((key) => `${key}=${process.env[key]}`),
  ].join("\n");

  hash.update(buildEnv);
  return hash.digest("hex");
}

function buildIsCurrent(fingerprint) {
  if (!existsSync(path.join(ROOT, ".next", "BUILD_ID"))) return false;
  if (!existsSync(BUILD_STAMP)) return false;

  try {
    const stamp = JSON.parse(readFileSync(BUILD_STAMP, "utf8"));
    return stamp?.fingerprint === fingerprint;
  } catch {
    return false;
  }
}

function ensureBuild() {
  const fingerprint = buildFingerprint();

  if (!FORCE_BUILD && buildIsCurrent(fingerprint)) {
    console.log("\nProduction build is current; skipping next build.");
    return;
  }

  console.log(
    FORCE_BUILD
      ? "\n--build requested; running next build..."
      : "\nBuild is missing or stale; running next build...",
  );
  runSync(process.execPath, [NEXT_BIN, "build"]);
  writeFileSync(
    BUILD_STAMP,
    `${JSON.stringify(
      { fingerprint, builtAt: new Date().toISOString() },
      null,
      2,
    )}\n`,
  );
}

function runSync(command, args) {
  const result = spawnSync(command, args, { cwd: ROOT, stdio: "inherit" });
  if (result.status !== 0) {
    throw new Error(`${command} exited with ${result.status}`);
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function startServer(port, appUrl, extraEnv = {}) {
  const env = {
    ...process.env,
    NODE_ENV: "production",
    PORT: String(port),
    CHECKOUT_CORRELATION_SECRET:
      process.env.CHECKOUT_CORRELATION_SECRET ||
      "freshcart-test-correlation-secret-0123456789",
    ...extraEnv,
  };

  if (appUrl) {
    env.APP_URL = appUrl;
    env.NEXT_PUBLIC_APP_URL = appUrl;
  } else {
    delete env.APP_URL;
    delete env.NEXT_PUBLIC_APP_URL;
  }

  const child = spawn(
    process.execPath,
    [NEXT_BIN, "start", "-p", String(port), "-H", "127.0.0.1"],
    { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] },
  );

  let output = "";
  child.stdout.on("data", (chunk) => {
    output += chunk;
  });
  child.stderr.on("data", (chunk) => {
    output += chunk;
  });
  child.readOutput = () => output;
  return child;
}

async function waitForServer(base, child) {
  const started = Date.now();

  while (Date.now() - started < 60_000) {
    if (child.exitCode !== null) {
      throw new Error(
        `Server exited early (code ${child.exitCode}):\n${child.readOutput()}`,
      );
    }

    try {
      const response = await fetch(`${base}/api/health`);
      if (response.ok) return;
    } catch {
      // Still starting.
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error(`Server did not start:\n${child.readOutput()}`);
}

function stopServer(child) {
  if (!child || child.exitCode !== null) return;

  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
      stdio: "ignore",
    });
  } else {
    child.kill("SIGTERM");
  }
}

function runSuite(file, extraEnv) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(ROOT, "tests", file)], {
      cwd: ROOT,
      env: { ...process.env, ...extraEnv },
      stdio: "inherit",
    });

    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${file} failed with exit code ${code}`));
    });
  });
}

try {
  ensureBuild();

  rmSync(TMP_DIR, { recursive: true, force: true });
  runSync(process.execPath, [
    TSC_BIN,
    path.join(ROOT, "src", "lib", "logging", "safe-error.ts"),
    "--outDir",
    TMP_DIR,
    "--module",
    "commonjs",
    "--target",
    "es2022",
    "--skipLibCheck",
    "--strict",
  ]);

  runSync(process.execPath, [
    TSC_BIN,
    path.join(ROOT, "src", "lib", "cart", "stock.ts"),
    path.join(ROOT, "src", "lib", "cart", "summary.ts"),
    "--outDir",
    TMP_DIR,
    "--module",
    "commonjs",
    "--target",
    "es2022",
    "--skipLibCheck",
    "--strict",
  ]);

  runSync(process.execPath, [
    TSC_BIN,
    path.join(ROOT, "src", "lib", "validation", "addresses.ts"),
    "--outDir",
    TMP_DIR,
    "--module",
    "commonjs",
    "--target",
    "es2022",
    "--skipLibCheck",
    "--strict",
  ]);

  runSync(process.execPath, [
    TSC_BIN,
    path.join(ROOT, "src", "lib", "validation", "auth.ts"),
    "--outDir",
    TMP_DIR,
    "--module",
    "commonjs",
    "--target",
    "es2022",
    "--skipLibCheck",
    "--strict",
  ]);

  runSync(process.execPath, [
    TSC_BIN,
    path.join(ROOT, "src", "lib", "orders", "checkout.ts"),
    path.join(ROOT, "src", "lib", "orders", "correlation-signature.ts"),
    path.join(ROOT, "src", "lib", "orders", "lock.ts"),
    path.join(ROOT, "src", "lib", "orders", "failures.ts"),
    path.join(ROOT, "src", "lib", "orders", "confirmation-ui.ts"),
    path.join(ROOT, "src", "lib", "orders", "presentation.ts"),
    "--outDir",
    TMP_DIR,
    "--module",
    "commonjs",
    "--target",
    "es2022",
    "--skipLibCheck",
    "--strict",
  ]);

  await runSuite("safe-error.test.mjs");
  await runSuite("cart-stock.test.mjs");
  await runSuite("cart-summary.test.mjs");
  await runSuite("checkout-unit.test.mjs");
  await runSuite("address-unit.test.mjs");
  await runSuite("auth-validation.test.mjs");
  await runSuite("checkout-confirmation-ui.test.mjs");
  await runSuite("checkout-lock.test.mjs");
  await runSuite("checkout-failures.test.mjs");
  await runSuite("order-presentation.test.mjs");
  await runSuite("orders-ui.test.mjs");

  if (SYNTHETIC_ONLY) {
    console.log(
      "\n[synthetic-only] Skipped live-upstream suites: smoke, catalog-http, security, auth, cart-wishlist, checkout-orders.",
    );
  } else {
    const port = await freePort();
    const origin = `http://127.0.0.1:${port}`;
    const server = startServer(port, origin);

    try {
      await waitForServer(origin, server);
      const env = {
        BASE_URL: origin,
        TEST_ORIGIN: origin,
        EXPECT_SECURE: "1",
      };

      const liveSuites = LIVE_ACCOUNT_ONLY
        ? ["smoke.mjs", "security.mjs", "auth.mjs", "address-live.mjs"]
        : [
            "smoke.mjs",
            "catalog-http.mjs",
            "security.mjs",
            "auth.mjs",
            "cart-wishlist.mjs",
            "checkout-orders.mjs",
          ];

      if (LIVE_ACCOUNT_ONLY) {
        console.log(
          "\n[live-account-only] Running smoke, security, auth, and address only; no cart, checkout, Stripe, or COD suites.",
        );
      }

      for (const suite of liveSuites) {
        await runSuite(suite, env);
      }
    } finally {
      stopServer(server);
    }
  }

  const failPort = await freePort();
  const failOrigin = `http://127.0.0.1:${failPort}`;
  const failServer = startServer(failPort, null);

  try {
    await waitForServer(failOrigin, failServer);
    await runSuite("fail-closed.mjs", {
      BASE_URL: failOrigin,
      TEST_ORIGIN: failOrigin,
    });
  } finally {
    stopServer(failServer);
  }

  const failurePort = await freePort();
  const failureOrigin = `http://127.0.0.1:${failurePort}`;
  const failureServer = startServer(failurePort, failureOrigin, {
    API_BASE_URL: "http://127.0.0.1:9",
  });

  try {
    await runSuite("failure.mjs", {
      BASE_URL: failureOrigin,
      TEST_ORIGIN: failureOrigin,
    });
  } finally {
    stopServer(failureServer);
  }

  // Route-level confirmation/deadline tests use a synthetic upstream so the
  // paid-order history is controlled exactly. The build still runs the real
  // BFF routes, auth/session verification, ownership filter, and guard.
  const mock = createMockUpstream();
  await mock.listen();
  const mockUrl = mock.url;

  try {
    const syntheticPort = await freePort();
    const syntheticOrigin = `http://127.0.0.1:${syntheticPort}`;
    const syntheticServer = startServer(syntheticPort, syntheticOrigin, {
      API_BASE_URL: mockUrl,
    });

    try {
      await waitForServer(syntheticOrigin, syntheticServer);
      const env = {
        BASE_URL: syntheticOrigin,
        TEST_ORIGIN: syntheticOrigin,
        MOCK_URL: mockUrl,
      };
      await runSuite("checkout-confirmation.mjs", env);
      await runSuite("checkout-marker-owner.mjs", env);
      await runSuite("order-detail.mjs", env);
      await runSuite("profile-password.mjs", env);
      await runSuite("address-book.mjs", env);
    } finally {
      stopServer(syntheticServer);
    }

    const secretPort = await freePort();
    const secretOrigin = `http://127.0.0.1:${secretPort}`;
    const secretServer = startServer(secretPort, secretOrigin, {
      API_BASE_URL: mockUrl,
      CHECKOUT_CORRELATION_SECRET: "",
    });

    try {
      await waitForServer(secretOrigin, secretServer);
      await runSuite("checkout-missing-secret.mjs", {
        BASE_URL: secretOrigin,
        TEST_ORIGIN: secretOrigin,
        MOCK_URL: mockUrl,
      });
    } finally {
      stopServer(secretServer);
    }

    const deadlinePort = await freePort();
    const deadlineOrigin = `http://127.0.0.1:${deadlinePort}`;
    const deadlineServer = startServer(deadlinePort, deadlineOrigin, {
      API_BASE_URL: mockUrl,
      CHECKOUT_REQUEST_DEADLINE_MS: "1500",
    });

    try {
      await waitForServer(deadlineOrigin, deadlineServer);
      await runSuite("checkout-deadline.mjs", {
        BASE_URL: deadlineOrigin,
        TEST_ORIGIN: deadlineOrigin,
        MOCK_URL: mockUrl,
      });
    } finally {
      stopServer(deadlineServer);
    }
  } finally {
    await mock.close();
  }

  console.log("\nAll test suites passed.");
} finally {
  rmSync(TMP_DIR, { recursive: true, force: true });
}
