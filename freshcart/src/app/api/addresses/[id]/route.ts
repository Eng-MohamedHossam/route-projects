import type { NextRequest } from "next/server";

import { removeAddressUpstream } from "@/lib/api/addresses";
import {
  assertSameOrigin,
  handleRouteError,
  jsonOk,
  noStoreHeaders,
} from "@/lib/api/bff";
import { ApiError } from "@/lib/api/client";
import {
  assertAddressOwned,
  getSessionAddresses,
} from "@/lib/addresses/server";
import { requireSession } from "@/lib/auth/session";
import { parseAddressId } from "@/lib/validation/addresses";

interface AddressRouteContext {
  params: Promise<{ id: string }>;
}

/**
 * Removes one of the authenticated user's saved addresses.
 *
 * The upstream returns a 500 CastError for malformed ObjectIds and reports
 * success for ids it did not delete. We therefore validate the id, load the
 * user's own list, and confirm ownership before calling upstream. A failed
 * lookup or a non-owned id fails closed without a DELETE request.
 */
export async function DELETE(
  request: NextRequest,
  context: AddressRouteContext,
) {
  try {
    assertSameOrigin(request);
    const session = await requireSession(request);
    const { id: rawId } = await context.params;
    const addressId = parseAddressId(rawId);

    if (!addressId) {
      throw new ApiError(400, "Invalid address id.", "validation_error", {
        fieldErrors: { id: "Invalid address id." },
      });
    }

    const addresses = await getSessionAddresses(session.token);
    assertAddressOwned(addresses, addressId);

    const result = await removeAddressUpstream(session.token, addressId);
    if (!result || !Array.isArray(result.data)) {
      throw new ApiError(
        502,
        "We couldn't remove that address right now. Please try again.",
        "upstream_error",
      );
    }

    return jsonOk(result, { headers: noStoreHeaders() });
  } catch (error) {
    return handleRouteError(error);
  }
}
