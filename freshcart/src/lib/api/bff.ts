import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import type { ZodType } from "zod";

import { env, requireAppOrigin } from "@/lib/config/env";
import { toSafeLog } from "@/lib/logging/safe-error";
import { ApiError } from "./client";

export function jsonOk<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function jsonError(
  status: number,
  message: string,
  extras?: Record<string, unknown>,
) {
  return NextResponse.json(
    { message, ...extras },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export function handleRouteError(error: unknown) {
  if (error instanceof ApiError) {
    return jsonError(error.status, error.message, {
      code: error.code,
      ...(error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}),
    });
  }

  // Never log the raw error: Axios configs contain the upstream token.
  console.error("[bff] Unhandled error", toSafeLog(error));
  return jsonError(500, "Something went wrong. Please try again.", {
    code: "internal_error",
  });
}

/**
 * CSRF defence in depth for state-changing BFF routes. Browsers send Origin on
 * cross-origin and same-origin fetch mutations; we accept only this app's
 * origin.
 *
 * In production the request Host must match the configured APP_URL host and
 * the Origin (when present) must equal APP_URL exactly. The request's own
 * origin is never trusted in production because it is derived from the
 * attacker-controllable Host header. Local development keeps the flexible
 * behaviour so `localhost` and LAN previews still work.
 */
export function assertSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const requestHost = request.headers.get("host");
  const requestUrl = new URL(request.url);

  if (env.IS_PRODUCTION) {
    // Fail closed: production must declare its canonical origin.
    const appOrigin = requireAppOrigin();

    // Trust only the Host header that matches the configured application.
    // `request.url` is not used here because Next may reconstruct it.
    if (
      !requestHost ||
      requestHost.toLowerCase() !== new URL(appOrigin).host.toLowerCase()
    ) {
      throw new ApiError(403, "Request host is not trusted.", "forbidden");
    }

    if (origin) {
      if (origin !== appOrigin) {
        throw new ApiError(403, "Cross-origin request blocked.", "forbidden");
      }
      return;
    }
  } else if (origin) {
    const allowed = new Set([
      requestUrl.origin,
      ...(env.APP_URL ? [env.APP_URL] : []),
    ]);
    if (!allowed.has(origin)) {
      throw new ApiError(403, "Cross-origin request blocked.", "forbidden");
    }
    return;
  }

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "same-origin" || fetchSite === "none") return;

  throw new ApiError(
    403,
    "Request origin could not be verified.",
    "forbidden",
  );
}

export interface ReadJsonBodyOptions {
  /** Reject bodies larger than this many UTF-8 bytes before parsing. */
  maxBytes?: number;
}

/**
 * Reads a body while enforcing the byte cap as chunks arrive. `request.text()`
 * would buffer a chunked or length-less body in full before the caller could
 * reject it, which lets an authenticated client force unnecessary memory use.
 */
async function readBoundedBody(
  request: NextRequest,
  maxBytes: number,
): Promise<string> {
  const body = request.body;
  if (!body) return "";

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new ApiError(413, "Request body is too large.", "bad_request");
      }

      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "Invalid JSON body.", "bad_request");
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // The stream may already be released after cancel().
    }
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder("utf-8").decode(bytes);
}

export async function readJsonBody<T>(
  request: NextRequest,
  schema: ZodType<T>,
  options: ReadJsonBodyOptions = {},
): Promise<T> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new ApiError(
      415,
      "Expected a JSON request body.",
      "bad_request",
    );
  }

  const { maxBytes } = options;
  const contentLength = request.headers.get("content-length");

  if (
    maxBytes !== undefined &&
    contentLength !== null &&
    Number(contentLength) > maxBytes
  ) {
    throw new ApiError(413, "Request body is too large.", "bad_request");
  }

  let text: string;
  try {
    text =
      maxBytes === undefined
        ? await request.text()
        : await readBoundedBody(request, maxBytes);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "Invalid JSON body.", "bad_request");
  }

  if (maxBytes !== undefined && Buffer.byteLength(text, "utf8") > maxBytes) {
    throw new ApiError(413, "Request body is too large.", "bad_request");
  }

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new ApiError(400, "Invalid JSON body.", "bad_request");
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "form";
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }

    throw new ApiError(
      400,
      "Please check the highlighted fields.",
      "validation_error",
      { fieldErrors },
    );
  }

  return parsed.data;
}

/**
 * Public origin used for Stripe return URLs. In production this is always the
 * configured canonical origin and never the request Host header.
 */
export function getPublicOrigin(request: NextRequest) {
  if (env.IS_PRODUCTION) return requireAppOrigin();

  return env.APP_URL ?? new URL(request.url).origin;
}

export function noStoreHeaders() {
  return { "Cache-Control": "no-store" } as const;
}

export function publicCacheHeaders(maxAgeSeconds = 60) {
  return {
    "Cache-Control": `public, max-age=0, s-maxage=${maxAgeSeconds}, stale-while-revalidate=300`,
  } as const;
}
