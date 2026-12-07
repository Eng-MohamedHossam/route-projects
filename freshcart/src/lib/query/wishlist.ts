"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { apiFetch } from "@/lib/api/browser-client";
import { useSession } from "@/components/providers/session-provider";
import { queryKeys } from "@/lib/query/keys";
import type {
  Product,
  WishlistMutationResponse,
  WishlistResponse,
} from "@/types/api";

export function useWishlist() {
  const { isAuthenticated } = useSession();

  return useQuery({
    queryKey: queryKeys.wishlist,
    queryFn: () => apiFetch<WishlistResponse>("/api/wishlist"),
    enabled: isAuthenticated,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}

export interface AddToWishlistInput {
  productId: string;
  product?: Product;
}

function reconcileWishlist(
  current: WishlistResponse | undefined,
  ids: string[],
  addedProduct?: Product,
): WishlistResponse | undefined {
  if (!current) return current;

  const idSet = new Set(ids);
  const products = current.data.filter((product) => idSet.has(product._id));

  if (
    addedProduct &&
    idSet.has(addedProduct._id) &&
    !products.some((product) => product._id === addedProduct._id)
  ) {
    products.push(addedProduct);
  }

  return { ...current, count: ids.length, data: products };
}

export function useAddToWishlist() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ productId }: AddToWishlistInput) =>
      apiFetch<WishlistMutationResponse>("/api/wishlist", {
        method: "POST",
        body: JSON.stringify({ productId }),
      }),
    onSuccess: (result, variables) => {
      queryClient.setQueryData<WishlistResponse>(
        queryKeys.wishlist,
        (current) => reconcileWishlist(current, result.data, variables.product),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.wishlist });
    },
  });
}

export function useRemoveFromWishlist() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (productId: string) =>
      apiFetch<WishlistMutationResponse>(
        `/api/wishlist/${encodeURIComponent(productId)}`,
        { method: "DELETE" },
      ),
    onSuccess: (result) => {
      queryClient.setQueryData<WishlistResponse>(
        queryKeys.wishlist,
        (current) => reconcileWishlist(current, result.data),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.wishlist });
    },
  });
}
