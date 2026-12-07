import type { NextRequest } from "next/server";

import {
  assertSameOrigin,
  handleRouteError,
  jsonOk,
  noStoreHeaders,
  readJsonBody,
} from "@/lib/api/bff";
import { ApiError } from "@/lib/api/client";
import { requireSession } from "@/lib/auth/session";
import { env } from "@/lib/config/env";
import { shouldRetainCheckoutLock } from "@/lib/orders/failures";
import {
  acquireCheckoutLock,
  checkoutLockKey,
  createCheckoutDeadline,
  releaseCheckoutLockAfterOutcome,
  resolveCheckoutDeadlineMs,
} from "@/lib/orders/lock";
import {
  loadCheckoutCart,
  placeCashOrder,
  toCheckoutError,
} from "@/lib/orders/server";
import {
  checkoutRequestSchema,
  MAX_CHECKOUT_BODY_BYTES,
} from "@/lib/validation/checkout";

/**
 * Cash-on-delivery order creation.
 *
 * Protections:
 * - Same-origin/CSRF check.
 * - Identity and cart id come from the verified session, never the client.
 * - Stock and cart shape are re-validated before the upstream mutation.
 * - One per-user process-local lock is shared with card-session creation. It
 *   reduces duplicate submissions in one instance and is not distributed.
 * - An ambiguous outcome retains the lock until expiry; it is still not an
 *   idempotency guarantee.
 */
export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const session = await requireSession(request);
    const { shippingAddress } = await readJsonBody(
      request,
      checkoutRequestSchema,
      { maxBytes: MAX_CHECKOUT_BODY_BYTES },
    );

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
      const order = await placeCashOrder(
        session.token,
        session.user.id,
        checkoutCart.cartId,
        shippingAddress,
        deadline,
      );

      return jsonOk(
        { order },
        { status: 201, headers: noStoreHeaders() },
      );
    } catch (error) {
      const mapped = toCheckoutError("cash", error);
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
