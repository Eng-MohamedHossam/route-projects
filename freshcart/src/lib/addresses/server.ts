import "server-only";

import { getAddressesUpstream } from "@/lib/api/addresses";
import { ApiError } from "@/lib/api/client";
import type { AddressesResponse } from "@/types/api";

/**
 * Loads the authenticated user's saved addresses.
 *
 * There is no user-id parameter: the upstream derives ownership from the token,
 * and the BFF never accepts a client-supplied user id.
 */
export async function getSessionAddresses(
  token: string,
): Promise<AddressesResponse> {
  const response = await getAddressesUpstream(token);

  if (!response || !Array.isArray(response.data)) {
    throw new ApiError(
      502,
      "We couldn't load your saved addresses right now. Please try again.",
      "upstream_error",
    );
  }

  return response;
}

/**
 * Confirms an address belongs to the authenticated user's own list before any
 * delete. The upstream reports success even for an id it did not delete, so a
 * successful upstream response is not proof of ownership or deletion. Failing
 * closed here keeps non-owned ids away from the upstream DELETE.
 */
export function assertAddressOwned(
  addresses: AddressesResponse,
  addressId: string,
): void {
  if (!addresses.data.some((address) => address._id === addressId)) {
    throw new ApiError(404, "Address not found.", "not_found");
  }
}
