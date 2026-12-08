"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useSession } from "@/components/providers/session-provider";
import { ApiClientError, apiFetch } from "@/lib/api/browser-client";
import type { CheckoutMarker } from "@/lib/orders/checkout";
import {
  readCheckoutMarker,
  writeCheckoutMarker,
} from "@/lib/orders/checkout-marker";
import type {
  CheckoutMarkerStatus,
  CheckoutMarkerStatusBffResponse,
} from "@/types/api";

interface CheckoutMarkerState {
  marker: CheckoutMarker | null;
  markerLoaded: boolean;
}

export interface VerifiedCheckoutMarkerState extends CheckoutMarkerState {
  /** Persists a freshly issued server marker without another round trip. */
  adopt: (marker: CheckoutMarker) => void;
}

/**
 * The browser cannot verify the marker's HMAC, so ownership is checked by the
 * BFF. A marker that fails verification is hidden but deliberately left in
 * storage: it may belong to another account that will return to this tab, and
 * the server still rejects it during session creation and confirmation.
 *
 * Revalidation runs when the server-rendered session fingerprint changes, which
 * covers login, logout, account switching, password replacement, and session
 * restoration. Focus/visibility revalidation catches a cookie changed in
 * another tab without a server render here.
 */
export function useVerifiedCheckoutMarker(): VerifiedCheckoutMarkerState {
  const { isAuthenticated, sessionKey } = useSession();
  const [state, setState] = useState<CheckoutMarkerState>({
    marker: null,
    markerLoaded: false,
  });
  const mountedRef = useRef(false);
  const requestRef = useRef(0);

  const commit = useCallback((marker: CheckoutMarker | null) => {
    setState((current) => {
      const signature = marker?.signature ?? null;
      // Keep the existing object so dismissal state survives a revalidation
      // that finds the same marker.
      if (current.markerLoaded && (current.marker?.signature ?? null) === signature) {
        return current;
      }
      return { marker, markerLoaded: true };
    });
  }, []);

  const validate = useCallback(async () => {
    if (!mountedRef.current) return;

    const requestId = ++requestRef.current;
    const local = readCheckoutMarker();

    if (!isAuthenticated || !local) {
      commit(null);
      return;
    }

    try {
      const result = await apiFetch<CheckoutMarkerStatusBffResponse>(
        "/api/checkout/marker",
        {
          method: "POST",
          body: JSON.stringify({ marker: local }),
        },
      );

      if (!mountedRef.current || requestId !== requestRef.current) return;
      commit(keepLocalMarker(result.status, local));
    } catch (error) {
      if (!mountedRef.current || requestId !== requestRef.current) return;

      if (
        error instanceof ApiClientError &&
        (error.status === 400 || error.status === 401)
      ) {
        // A structurally invalid marker or an expired session cannot be
        // attributed to this account. Do not delete the stored marker.
        commit(null);
        return;
      }

      // Fail safe: when ownership cannot be checked, keep the warning rather
      // than hide a possibly unresolved payment attempt.
      commit(local);
    }
  }, [commit, isAuthenticated]);

  const adopt = useCallback((marker: CheckoutMarker) => {
    // Cancel any in-flight validation: it read storage before this write and
    // must not overwrite the freshly issued marker when it resolves.
    requestRef.current += 1;
    writeCheckoutMarker(marker);
    setState({ marker, markerLoaded: true });
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const timer = setTimeout(() => void validate(), 0);

    return () => {
      mountedRef.current = false;
      // Invalidate any in-flight check so a stale session's result cannot
      // overwrite the state after a login/logout/account switch.
      requestRef.current += 1;
      clearTimeout(timer);
    };
  }, [validate, sessionKey]);

  useEffect(() => {
    function revalidateWhenVisible() {
      if (document.visibilityState === "visible") void validate();
    }

    window.addEventListener("focus", revalidateWhenVisible);
    document.addEventListener("visibilitychange", revalidateWhenVisible);

    return () => {
      window.removeEventListener("focus", revalidateWhenVisible);
      document.removeEventListener("visibilitychange", revalidateWhenVisible);
    };
  }, [validate]);

  return {
    ...state,
    adopt,
  };
}

function keepLocalMarker(
  status: CheckoutMarkerStatus,
  local: CheckoutMarker,
): CheckoutMarker | null {
  return status === "valid" || status === "unavailable" ? local : null;
}
