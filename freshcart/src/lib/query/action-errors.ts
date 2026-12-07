"use client";

import { useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ApiClientError } from "@/lib/api/browser-client";
import { safeNextPath } from "@/lib/auth/redirects";
import { queryKeys } from "@/lib/query/keys";

interface ClientRouter {
  replace(href: string): void;
}

export function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiClientError && error.status === 401;
}

export function loginHrefForCurrentPage(): string {
  const current =
    typeof window === "undefined"
      ? "/"
      : `${window.location.pathname}${window.location.search}`;
  const next = safeNextPath(current, "/");
  return `/login?next=${encodeURIComponent(next)}`;
}

export function redirectToLogin(
  router: ClientRouter,
  queryClient: QueryClient,
): void {
  queryClient.clear();
  router.replace(loginHrefForCurrentPage());
}

function messageFor(error: unknown, fallback: string): string {
  return error instanceof ApiClientError && error.message
    ? error.message
    : fallback;
}

/** Shared 401 handling for query reads (for example, an expired session). */
export function useSessionExpiryRedirect(error: unknown): void {
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (isUnauthorized(error)) redirectToLogin(router, queryClient);
  }, [error, router, queryClient]);
}

interface ActionErrorOptions {
  fallback?: string;
  /** Stock conflicts may mean the cart is stale; reconcile it in the background. */
  invalidateCart?: boolean;
}

/** Shared mutation error handling: redirect on 401, safe toast otherwise. */
export function useActionErrorHandler() {
  const router = useRouter();
  const queryClient = useQueryClient();

  return useCallback(
    (error: unknown, options: ActionErrorOptions = {}) => {
      if (isUnauthorized(error)) {
        redirectToLogin(router, queryClient);
        return;
      }

      if (
        options.invalidateCart &&
        error instanceof ApiClientError &&
        error.status === 409
      ) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
      }

      toast.error(
        messageFor(
          error,
          options.fallback ?? "Something went wrong. Please try again.",
        ),
      );
    },
    [router, queryClient],
  );
}
