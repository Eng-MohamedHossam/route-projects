import "server-only";

import type {
  WishlistMutationResponse,
  WishlistResponse,
} from "@/types/api";
import { apiRequest } from "./client";

export function getWishlistUpstream(token: string): Promise<WishlistResponse> {
  return apiRequest<WishlistResponse>(
    { url: "/v1/wishlist", method: "GET" },
    token,
  );
}

export function addToWishlistUpstream(
  token: string,
  productId: string,
): Promise<WishlistMutationResponse> {
  return apiRequest<WishlistMutationResponse>(
    {
      url: "/v1/wishlist",
      method: "POST",
      data: { productId },
    },
    token,
  );
}

export function removeFromWishlistUpstream(
  token: string,
  productId: string,
): Promise<WishlistMutationResponse> {
  return apiRequest<WishlistMutationResponse>(
    {
      url: `/v1/wishlist/${encodeURIComponent(productId)}`,
      method: "DELETE",
    },
    token,
  );
}
