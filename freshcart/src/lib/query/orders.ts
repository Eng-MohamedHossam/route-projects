"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { useSession } from "@/components/providers/session-provider";
import { apiFetch } from "@/lib/api/browser-client";
import type { CheckoutMarker } from "@/lib/orders/checkout";
import { readCheckoutMarker } from "@/lib/orders/checkout-marker";
import { queryKeys } from "@/lib/query/keys";
import type { CheckoutAddressFormValues } from "@/lib/validation/checkout";
import type {
  CashCheckoutBffResponse,
  CheckoutConfirmationBffResponse,
  CheckoutSessionBffResponse,
  OrdersBffResponse,
} from "@/types/api";

function checkoutBody(
  shippingAddress: CheckoutAddressFormValues,
  marker?: CheckoutMarker | null,
) {
  return JSON.stringify({
    shippingAddress,
    ...(marker ? { marker } : {}),
  });
}

export function useOrders() {
  const { isAuthenticated } = useSession();

  return useQuery({
    queryKey: queryKeys.orders,
    queryFn: () => apiFetch<OrdersBffResponse>("/api/orders"),
    enabled: isAuthenticated,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}

/**
 * Server-evaluated checkout confirmation. The marker is only an input; the BFF
 * verifies its HMAC signature and performs the order lookup before returning a
 * state. A tampered marker therefore cannot produce `confirmed`.
 */
export function useCheckoutConfirmation(marker: CheckoutMarker | null) {
  const { isAuthenticated } = useSession();
  const markerKey = marker ? JSON.stringify(marker) : "none";

  return useQuery({
    queryKey: queryKeys.checkoutConfirmation(markerKey),
    queryFn: () =>
      apiFetch<CheckoutConfirmationBffResponse>("/api/orders/confirmation", {
        method: "POST",
        body: JSON.stringify(marker ? { marker } : {}),
      }),
    enabled: isAuthenticated,
    retry: 0,
    staleTime: 0,
  });
}

/**
 * Cash order creation. No automatic retry: an ambiguous network failure may
 * have created an order, so retrying is always an explicit user decision.
 */
export function useCreateCashOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: 0,
    mutationFn: (shippingAddress: CheckoutAddressFormValues) =>
      apiFetch<CashCheckoutBffResponse>("/api/checkout/cash", {
        method: "POST",
        body: checkoutBody(shippingAddress),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders });
    },
  });
}

/**
 * Stripe session creation. No automatic retry: each call creates an independent
 * session, so a retry could produce multiple payable pages.
 */
export function useCreateCheckoutSession() {
  return useMutation({
    retry: 0,
    mutationFn: (shippingAddress: CheckoutAddressFormValues) =>
      apiFetch<CheckoutSessionBffResponse>("/api/checkout/session", {
        method: "POST",
        body: checkoutBody(shippingAddress, readCheckoutMarker()),
      }),
  });
}
