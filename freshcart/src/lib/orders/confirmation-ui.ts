/**
 * Pure view-state helpers for the orders confirmation panel. No React or
 * browser APIs so the Node test runner can exercise the state transitions.
 */

export interface PaymentStatusPanelState {
  markerLoaded: boolean;
  dismissed: boolean;
  hasEvaluation: boolean;
  isError: boolean;
}

export type PaymentStatusPanelMode =
  | "hidden"
  | "loading"
  | "evaluation"
  | "error";

/**
 * A failed confirmation check is shown ahead of stale evaluation data. A user
 * who dismissed the panel keeps it hidden, but the marker is not affected.
 */
export function paymentStatusPanelMode(
  state: PaymentStatusPanelState,
): PaymentStatusPanelMode {
  if (!state.markerLoaded || state.dismissed) return "hidden";
  if (state.isError) return "error";
  if (state.hasEvaluation) return "evaluation";
  return "loading";
}

export interface CheckoutReentryState {
  markerLoaded: boolean;
  hasMarkerAttempts: boolean;
  uncertainSession: boolean;
  paymentMethod: "cash" | "card";
  reentryConfirmed: boolean;
}

export interface CheckoutReentryView {
  hasPreviousAttempt: boolean;
  reentryWarning: boolean;
  cardBlocked: boolean;
}

/**
 * Card checkout stays blocked until the verified marker has loaded, and it
 * requires an explicit acknowledgement before a new card attempt when an
 * earlier attempt exists. A marker that failed ownership verification is
 * passed as `hasMarkerAttempts: false`, so another account's stale marker does
 * not warn or block a legitimate new checkout.
 */
export function checkoutReentryView(
  state: CheckoutReentryState,
): CheckoutReentryView {
  const hasPreviousAttempt =
    state.uncertainSession || state.hasMarkerAttempts;

  return {
    hasPreviousAttempt,
    reentryWarning:
      state.markerLoaded &&
      state.paymentMethod === "card" &&
      hasPreviousAttempt,
    cardBlocked:
      state.paymentMethod === "card" &&
      (!state.markerLoaded ||
        (hasPreviousAttempt && !state.reentryConfirmed)),
  };
}

export interface DismissibleMarkerState<TMarker> {
  marker: TMarker | null;
  dismissed: boolean;
}

/**
 * Dismissing the payment panel is presentation-only: the marker survives so
 * the previous-attempt warning, cart notice, and later confirmation checks keep
 * working across navigation and reloads within the tab.
 */
export function dismissPaymentStatus<TMarker>(
  state: DismissibleMarkerState<TMarker>,
): DismissibleMarkerState<TMarker> {
  return { marker: state.marker, dismissed: true };
}
