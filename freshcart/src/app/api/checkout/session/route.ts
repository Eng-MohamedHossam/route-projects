import type { NextRequest } from "next/server";

import {
  assertSameOrigin,
  getPublicOrigin,
  handleRouteError,
  jsonOk,
  noStoreHeaders,
  readJsonBody,
} from "@/lib/api/bff";
import { ApiError } from "@/lib/api/client";
import { requireSession } from "@/lib/auth/session";
import { env } from "@/lib/config/env";
import {
  acquireCheckoutLock,
  checkoutLockKey,
  createCheckoutDeadline,
  releaseCheckoutLockAfterOutcome,
  resolveCheckoutDeadlineMs,
} from "@/lib/orders/lock";
import { shouldRetainCheckoutLock } from "@/lib/orders/failures";
import {
  loadCheckoutCart,
  requireCorrelationSecret,
  startCheckoutSession,
  toCheckoutError,
} from "@/lib/orders/server";
import {
  checkoutSessionRequestSchema,
  MAX_CHECKOUT_BODY_BYTES,
} from "@/lib/validation/checkout";

/**
 * Stripe Checkout session creation.
 *
 * There is deliberately no automatic retry: repeated calls create independent
 * sessions. The returned Stripe URL is used once for the browser redirect and is
 * never logged, stored, or echoed in errors.
 *
 * COD and card-session creation share one per-user lock. An ambiguous outcome
 * keeps the lock until its TTL expires so a rapid retry cannot create a second
 * payable page while the upstream may still be completing the first.
 */
export async function POST(request: NextRequest) {
  const requestStartedAt = Date.now();

  try {
    assertSameOrigin(request);
    const session = await requireSession(request);
    const { shippingAddress, marker } = await readJsonBody(
      request,
      checkoutSessionRequestSchema,
      { maxBytes: MAX_CHECKOUT_BODY_BYTES },
    );
    const secret = requireCorrelationSecret();

    const lockKey = checkoutLockKey(session.user.id);
    const lockToken = acquireCheckoutLock(lockKey);
    if (!lockToken) {
      throw new ApiError(
        409,
        "A checkout is already in progress. Wait a moment, then check your orders before trying again.",
        "checkout_in_progress",
      );
    }

    const deadline = createCheckoutDeadline(
      resolveCheckoutDeadlineMs(env.CHECKOUT_REQUEST_DEADLINE_MS),
    );
    let retainLock = false;
    let mutationStarted = false;

    try {
      const checkoutCart = await loadCheckoutCart(session.token, deadline);
      mutationStarted = true;
      const result = await startCheckoutSession({
        token: session.token,
        userId: session.user.id,
        checkoutCart,
        origin: getPublicOrigin(request),
        shippingAddress,
        requestStartedAt,
        existingMarker: marker,
        secret,
        signal: deadline,
      });

      return jsonOk(result, { headers: noStoreHeaders() });
    } catch (error) {
      const mapped = toCheckoutError("session", error);
      retainLock = shouldRetainCheckoutLock({
        mutationStarted,
        isApiError: mapped instanceof ApiError,
        code: mapped instanceof ApiError ? mapped.code : undefined,
      });
      throw mapped;
    } finally {
      releaseCheckoutLockAfterOutcome(lockKey, lockToken, retainLock);
    }
  } catch (error) {
    return handleRouteError(error);
  }
}
