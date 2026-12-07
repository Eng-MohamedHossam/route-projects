/**
 * Server-side integrity protection for checkout correlation.
 *
 * The tab-scoped marker is client-controlled. Structural validation alone cannot
 * tell a genuine correlation from an edited one, so the complete envelope is
 * signed here with a server-only HMAC key. The canonical payload binds the
 * verified user id, the envelope metadata, and every attempt field in order.
 *
 * This module uses Node's `crypto` and must only be imported from server code.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

import {
  appendCheckoutAttempt,
  CHECKOUT_CLOCK_SKEW_MS,
  CHECKOUT_MARKER_TTL_MS,
  isCheckoutMarker,
  type CheckoutAttempt,
  type CheckoutMarker,
} from "./checkout";

export const CORRELATION_SIGNATURE_VERSION = 2 as const;
export const MIN_CORRELATION_SECRET_LENGTH = 32;

/**
 * Local-development fallback. It is deliberately not accepted in production:
 * `resolveCorrelationSecret` fails closed there so an unconfigured deployment
 * can never verify (or confirm) a payment.
 */
const DEVELOPMENT_SECRET =
  "freshcart-local-correlation-secret-not-for-production-use";

export type CorrelationSecretResult =
  | { ok: true; secret: string }
  | { ok: false; reason: "missing" | "too_short" };

export function resolveCorrelationSecret(
  nodeEnv: string,
  rawSecret: string | undefined,
): CorrelationSecretResult {
  const value = rawSecret?.trim();

  if (value && value.length >= MIN_CORRELATION_SECRET_LENGTH) {
    return { ok: true, secret: value };
  }

  if (nodeEnv === "production") {
    return { ok: false, reason: value ? "too_short" : "missing" };
  }

  return { ok: true, secret: DEVELOPMENT_SECRET };
}

export interface CheckoutEnvelopePayload {
  userId: string;
  createdAt: number;
  sequence: number;
  attempts: CheckoutAttempt[];
}

/**
 * Deterministic canonical encoding. A fixed key order and an explicit field
 * allowlist avoid ambiguity between fields and reject any unsigned extras.
 */
export function canonicalCheckoutPayload(
  payload: CheckoutEnvelopePayload,
): string {
  return JSON.stringify({
    v: CORRELATION_SIGNATURE_VERSION,
    userId: payload.userId,
    createdAt: payload.createdAt,
    sequence: payload.sequence,
    attempts: payload.attempts.map(
      ({ startedAt, clock, fingerprint, itemCount, subtotal, issuedAt }) => ({
        startedAt,
        clock,
        fingerprint,
        itemCount,
        subtotal,
        issuedAt,
      }),
    ),
  });
}

export function signCheckoutMarker(
  secret: string,
  payload: CheckoutEnvelopePayload,
): string {
  return createHmac("sha256", secret)
    .update(canonicalCheckoutPayload(payload))
    .digest("hex");
}

export function verifyCheckoutMarkerSignature(
  secret: string,
  payload: CheckoutEnvelopePayload,
  signature: unknown,
): boolean {
  if (typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) {
    return false;
  }

  const expected = Buffer.from(signCheckoutMarker(secret, payload), "hex");
  const received = Buffer.from(signature.toLowerCase(), "hex");

  if (expected.length !== received.length) return false;
  return timingSafeEqual(expected, received);
}

export type MarkerVerification =
  | { ok: true; marker: CheckoutMarker }
  | {
      ok: false;
      reason:
        | "invalid_marker"
        | "invalid_signature"
        | "verification_unavailable";
    };

/**
 * Verifies the complete envelope before any field is trusted. Editing,
 * reordering, removing, duplicating, truncating, or adding an attempt changes
 * the canonical payload and invalidates the MAC.
 */
export function verifyCheckoutMarker(
  raw: unknown,
  userId: string,
  secret: string | null,
  now: number,
): MarkerVerification {
  if (!isCheckoutMarker(raw)) {
    return { ok: false, reason: "invalid_marker" };
  }

  if (!secret) {
    return { ok: false, reason: "verification_unavailable" };
  }

  if (
    raw.createdAt > now + CHECKOUT_CLOCK_SKEW_MS ||
    now - raw.createdAt > CHECKOUT_MARKER_TTL_MS
  ) {
    return { ok: false, reason: "invalid_marker" };
  }

  for (const attempt of raw.attempts) {
    const issuedAt = attempt.issuedAt;
    const startedAt = Date.parse(attempt.startedAt);

    if (
      !Number.isFinite(issuedAt) ||
      issuedAt <= 0 ||
      issuedAt > now + CHECKOUT_CLOCK_SKEW_MS ||
      now - issuedAt > CHECKOUT_MARKER_TTL_MS ||
      !Number.isFinite(startedAt) ||
      startedAt > now + CHECKOUT_CLOCK_SKEW_MS
    ) {
      return { ok: false, reason: "invalid_marker" };
    }
  }

  const payload: CheckoutEnvelopePayload = {
    userId,
    createdAt: raw.createdAt,
    sequence: raw.sequence,
    attempts: raw.attempts,
  };

  if (!verifyCheckoutMarkerSignature(secret, payload, raw.signature)) {
    return { ok: false, reason: "invalid_signature" };
  }

  return { ok: true, marker: raw };
}

/**
 * Verifies an optional existing envelope, appends the new server-generated
 * attempt, and signs the complete envelope. An invalid existing marker is
 * discarded entirely; no client-supplied attempt is ever re-signed.
 */
export function issueCheckoutMarker(
  existing: unknown,
  attempt: CheckoutAttempt,
  userId: string,
  secret: string,
  now: number,
): CheckoutMarker {
  const verification = verifyCheckoutMarker(
    existing,
    userId,
    secret,
    now,
  );
  const base = verification.ok ? verification.marker : null;
  const unsigned = appendCheckoutAttempt(base, attempt, now);

  const payload: CheckoutEnvelopePayload = {
    userId,
    createdAt: unsigned.createdAt,
    sequence: unsigned.sequence,
    attempts: unsigned.attempts,
  };

  return {
    ...unsigned,
    signature: signCheckoutMarker(secret, payload),
  };
}
