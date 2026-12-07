"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { useSession } from "@/components/providers/session-provider";
import { apiFetch } from "@/lib/api/browser-client";
import { queryKeys } from "@/lib/query/keys";
import type { AddressInput } from "@/lib/validation/addresses";
import type {
  AddressMutationResponse,
  AddressesResponse,
} from "@/types/api";

function toAddressesResponse(
  result: AddressMutationResponse,
): AddressesResponse {
  return {
    results: result.data.length,
    status: "success",
    data: result.data,
  };
}

export function useAddresses() {
  const { isAuthenticated } = useSession();

  return useQuery({
    queryKey: queryKeys.addresses,
    queryFn: () => apiFetch<AddressesResponse>("/api/addresses"),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });
}

/**
 * Adds an address and reconciles the shared address cache. Checkout reads the
 * same `queryKeys.addresses` entry, so an address added here is immediately
 * available to the checkout picker without a separate request or a reload.
 */
export function useAddAddress() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: AddressInput) =>
      apiFetch<AddressMutationResponse>("/api/addresses", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: (result) => {
      queryClient.setQueryData<AddressesResponse>(
        queryKeys.addresses,
        toAddressesResponse(result),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.addresses });
    },
  });
}

/**
 * Removes an address and reconciles the same shared cache. The BFF has already
 * confirmed ownership, so the returned list is the authenticated user's list.
 */
export function useRemoveAddress() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (addressId: string) =>
      apiFetch<AddressMutationResponse>(
        `/api/addresses/${encodeURIComponent(addressId)}`,
        { method: "DELETE" },
      ),
    onSuccess: (result) => {
      queryClient.setQueryData<AddressesResponse>(
        queryKeys.addresses,
        toAddressesResponse(result),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.addresses });
    },
  });
}
