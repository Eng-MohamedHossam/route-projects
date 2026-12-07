import type { NextRequest } from "next/server";

import { addAddressUpstream } from "@/lib/api/addresses";
import {
  assertSameOrigin,
  handleRouteError,
  jsonOk,
  noStoreHeaders,
  readJsonBody,
} from "@/lib/api/bff";
import { ApiError } from "@/lib/api/client";
import { getSessionAddresses } from "@/lib/addresses/server";
import { requireSession } from "@/lib/auth/session";
import { addressInputSchema } from "@/lib/validation/addresses";

/** Saved-address list for checkout and the account address book. */
export async function GET(request: NextRequest) {
  try {
    const session = await requireSession(request);
    const addresses = await getSessionAddresses(session.token);

    return jsonOk(addresses, { headers: noStoreHeaders() });
  } catch (error) {
    return handleRouteError(error);
  }
}

/**
 * Adds a saved address.
 *
 * The upstream accepts `{}` and creates a blank address, so this BFF is the
 * real validation gate. Identity comes only from the verified session; no user
 * id is accepted from the client.
 */
export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const session = await requireSession(request);
    const input = await readJsonBody(request, addressInputSchema, {
      maxBytes: 8 * 1024,
    });

    const result = await addAddressUpstream(session.token, input);
    if (!result || !Array.isArray(result.data)) {
      throw new ApiError(
        502,
        "We couldn't add that address right now. Please try again.",
        "upstream_error",
      );
    }

    return jsonOk(result, { headers: noStoreHeaders() });
  } catch (error) {
    return handleRouteError(error);
  }
}
