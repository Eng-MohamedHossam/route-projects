"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { apiFetch } from "@/lib/api/browser-client";
import { useSession } from "@/components/providers/session-provider";
import { queryKeys } from "@/lib/query/keys";
import type { CartResponse } from "@/types/api";

export function useCart() {
  const { isAuthenticated } = useSession();

  return useQuery({
    queryKey: queryKeys.cart,
    queryFn: () => apiFetch<CartResponse>("/api/cart"),
    enabled: isAuthenticated,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}

export function useAddToCart() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (productId: string) =>
      apiFetch<CartResponse>("/api/cart", {
        method: "POST",
        body: JSON.stringify({ productId }),
      }),
    onSuccess: (cart) => {
      queryClient.setQueryData(queryKeys.cart, cart);
    },
  });
}

export interface UpdateCartItemInput {
  productId: string;
  count: number;
}

export function useUpdateCartItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ productId, count }: UpdateCartItemInput) =>
      apiFetch<CartResponse>(
        `/api/cart/${encodeURIComponent(productId)}`,
        {
          method: "PUT",
          body: JSON.stringify({ count }),
        },
      ),
    onSuccess: (cart) => {
      queryClient.setQueryData(queryKeys.cart, cart);
    },
  });
}

export function useRemoveCartItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (productId: string) =>
      apiFetch<CartResponse>(
        `/api/cart/${encodeURIComponent(productId)}`,
        { method: "DELETE" },
      ),
    onSuccess: (cart) => {
      queryClient.setQueryData(queryKeys.cart, cart);
    },
  });
}

export function useClearCart() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () =>
      apiFetch<CartResponse>("/api/cart", { method: "DELETE" }),
    onSuccess: (cart) => {
      queryClient.setQueryData(queryKeys.cart, cart);
    },
  });
}
