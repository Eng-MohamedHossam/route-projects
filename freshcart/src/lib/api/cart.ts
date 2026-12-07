import "server-only";

import type { CartResponse } from "@/types/api";
import { apiRequest } from "./client";

export function getCartUpstream(
  token: string,
  signal?: AbortSignal,
): Promise<CartResponse> {
  return apiRequest<CartResponse>(
    { url: "/v2/cart", method: "GET", ...(signal ? { signal } : {}) },
    token,
  );
}

export function addToCartUpstream(
  token: string,
  productId: string,
): Promise<CartResponse> {
  return apiRequest<CartResponse>(
    {
      url: "/v2/cart",
      method: "POST",
      data: { productId },
    },
    token,
  );
}

export function updateCartItemUpstream(
  token: string,
  productId: string,
  count: number,
): Promise<CartResponse> {
  return apiRequest<CartResponse>(
    {
      url: `/v2/cart/${encodeURIComponent(productId)}`,
      method: "PUT",
      data: { count },
    },
    token,
  );
}

export function removeCartItemUpstream(
  token: string,
  productId: string,
): Promise<CartResponse> {
  return apiRequest<CartResponse>(
    {
      url: `/v2/cart/${encodeURIComponent(productId)}`,
      method: "DELETE",
    },
    token,
  );
}

export function clearCartUpstream(token: string): Promise<CartResponse> {
  return apiRequest<CartResponse>(
    { url: "/v2/cart", method: "DELETE" },
    token,
  );
}
