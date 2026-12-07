import "server-only";

import type { AddressInput } from "@/lib/validation/addresses";
import type {
  AddressMutationResponse,
  AddressesResponse,
} from "@/types/api";
import { apiRequest } from "./client";

export function getAddressesUpstream(
  token: string,
): Promise<AddressesResponse> {
  return apiRequest<AddressesResponse>(
    { url: "/v1/addresses", method: "GET" },
    token,
  );
}

/**
 * Adds an address. The upstream returns `200` with the full updated list and
 * performs no validation itself, so callers must validate before invoking this.
 */
export function addAddressUpstream(
  token: string,
  payload: AddressInput,
): Promise<AddressMutationResponse> {
  return apiRequest<AddressMutationResponse>(
    {
      url: "/v1/addresses",
      method: "POST",
      data: payload,
    },
    token,
  );
}

/**
 * Removes an address by id. Callers must confirm ownership first: the upstream
 * reports success for non-owned ids without deleting them.
 */
export function removeAddressUpstream(
  token: string,
  addressId: string,
): Promise<AddressMutationResponse> {
  return apiRequest<AddressMutationResponse>(
    {
      url: `/v1/addresses/${encodeURIComponent(addressId)}`,
      method: "DELETE",
    },
    token,
  );
}
