import type { NextRequest } from "next/server";

import {
  assertSameOrigin,
  handleRouteError,
  jsonOk,
  noStoreHeaders,
  readJsonBody,
} from "@/lib/api/bff";
import { requireSession } from "@/lib/auth/session";
import { evaluateSessionCheckout } from "@/lib/orders/server";
import {
  checkoutConfirmationRequestSchema,
  MAX_CHECKOUT_BODY_BYTES,
} from "@/lib/validation/checkout";

/**
 * Server-evaluated payment confirmation.
 *
 * The client submits its tab-scoped marker, but nothing in it is trusted until
 * the BFF has verified the HMAC signature and the signed user id against the
 * verified session. The order lookup and correlation evaluation also happen
 * here, so the browser only receives a state and its own safe order objects.
 *
 * Contract:
 * - A structurally invalid, legacy, or extra-key marker is rejected by the
 *   strict request schema with `400 validation_error` before any order lookup.
 * - A structurally valid marker with a bad signature (tampered, forged, or
 *   signed for another user) returns `200` with an `unconfirmed` state after
 *   the independent paid-order guard.
 * - A missing marker is never `confirmed` or `pending`.
 *
 * Neither path ever returns `confirmed` without a verified marker and never
 * leaks signature internals.
 */
export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const session = await requireSession(request);
    const { marker } = await readJsonBody(
      request,
      checkoutConfirmationRequestSchema,
      { maxBytes: MAX_CHECKOUT_BODY_BYTES },
    );

    const result = await evaluateSessionCheckout(
      session.token,
      session.user.id,
      marker,
    );

    return jsonOk(result, { headers: noStoreHeaders() });
  } catch (error) {
    return handleRouteError(error);
  }
}
