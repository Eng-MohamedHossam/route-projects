import "server-only";

import type { ShippingAddressInput } from "@/lib/validation/checkout";
import type {
  CashOrderResponse,
  CheckoutSessionResponse,
  Order,
} from "@/types/api";
import {
  apiRequest,
  apiRequestWithMeta,
  type ApiResponseWithMeta,
} from "./client";

export function getOrdersUpstream(
  token: string,
  userId: string,
): Promise<Order[]> {
  return apiRequest<Order[]>(
    {
      url: `/v1/orders/user/${encodeURIComponent(userId)}`,
      method: "GET",
    },
    token,
  );
}

export function createCashOrderUpstream(
  token: string,
  cartId: string,
  shippingAddress: ShippingAddressInput,
  signal?: AbortSignal,
): Promise<CashOrderResponse> {
  return apiRequest<CashOrderResponse>(
    {
      url: `/v2/orders/${encodeURIComponent(cartId)}`,
      method: "POST",
      data: { shippingAddress },
      ...(signal ? { signal } : {}),
    },
    token,
  );
}

export function createCheckoutSessionUpstream(
  token: string,
  cartId: string,
  origin: string,
  shippingAddress: ShippingAddressInput,
  signal?: AbortSignal,
): Promise<ApiResponseWithMeta<CheckoutSessionResponse>> {
  return apiRequestWithMeta<CheckoutSessionResponse>(
    {
      url: `/v1/orders/checkout-session/${encodeURIComponent(cartId)}`,
      method: "POST",
      params: { url: origin },
      data: { shippingAddress },
      ...(signal ? { signal } : {}),
    },
    token,
  );
}
