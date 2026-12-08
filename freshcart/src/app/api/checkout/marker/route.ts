import type { NextRequest } from "next/server";

import {
  assertSameOrigin,
  handleRouteError,
  jsonOk,
  noStoreHeaders,
  readJsonBody,
} from "@/lib/api/bff";
import { requireSession } from "@/lib/auth/session";
import { verifySessionCheckoutMarker } from "@/lib/orders/server";
import {
  checkoutConfirmationRequestSchema,
  MAX_CHECKOUT_BODY_BYTES,
} from "@/lib/validation/checkout";

/**
 * Reports whether a tab-scoped marker belongs to the authenticated session.
 *
 * The browser cannot verify the HMAC itself, so this route is the only way to
 * distinguish the current user's pending attempt from another account's stale
 * marker. It is advisory: it never authorizes a payment, and the marker remains
 * server-verified again during session creation and confirmation.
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

    const status = verifySessionCheckoutMarker(session.user.id, marker);
    return jsonOk({ status }, { headers: noStoreHeaders() });
  } catch (error) {
    return handleRouteError(error);
  }
}
