"use client";

import {
  CHECKOUT_MARKER_VERSION,
  isCheckoutMarker,
  isMarkerFresh,
  type CheckoutMarker,
} from "@/lib/orders/checkout";

/**
 * Tab-scoped checkout marker. It stores only correlation metadata: no Stripe
 * URL, session id, shipping address, or payment data.
 */
const STORAGE_KEY = "freshcart.checkout.v2";
const LEGACY_STORAGE_KEY = "freshcart.checkout.v1";

function storage(): Storage | null {
  if (typeof window === "undefined") return null;

  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function readCheckoutMarker(now: number = Date.now()): CheckoutMarker | null {
  const store = storage();
  if (!store) return null;

  try {
    store.removeItem(LEGACY_STORAGE_KEY);

    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return null;

    const parsed: unknown = JSON.parse(raw);
    if (
      !isCheckoutMarker(parsed) ||
      parsed.version !== CHECKOUT_MARKER_VERSION ||
      !isMarkerFresh(parsed, now)
    ) {
      store.removeItem(STORAGE_KEY);
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export function writeCheckoutMarker(marker: CheckoutMarker): void {
  const store = storage();
  if (!store) return;

  try {
    store.setItem(STORAGE_KEY, JSON.stringify(marker));
    store.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Quota or privacy mode: confirmation degrades to the order list.
  }
}

export function clearCheckoutMarker(): void {
  const store = storage();
  if (!store) return;

  try {
    store.removeItem(STORAGE_KEY);
    store.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
}
