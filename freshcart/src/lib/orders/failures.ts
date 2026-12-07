/**
 * Pure classification of checkout upstream failures. Kept separate from the
 * server-only order module so the Node test runner can exercise it.
 *
 * Rule: a timeout, network failure, 5xx, malformed success body, or unreadable
 * result is NOT a confirmed failure. The session may exist or the order may have
 * been created. These are surfaced as explicit "outcome unknown" codes so the UI
 * never tells the user they were not charged.
 */

export type CheckoutFlow = "session" | "cash";

export type CheckoutFailureKind =
  | "unauthorized"
  | "known"
  | "cart_changed"
  | "session_outcome_unknown"
  | "order_outcome_unknown";

export function classifyCheckoutFailure(
  flow: CheckoutFlow,
  status: number,
  code?: string,
): CheckoutFailureKind {
  if (status === 401 || status === 403) return "unauthorized";
  if (status === 400 || status === 422) return "known";
  if (status === 429) return "known";
  if (status === 404 || status === 409) return "cart_changed";

  if (
    status === 0 ||
    status >= 500 ||
    code === "network_error" ||
    code === "upstream_error" ||
    code === "timeout"
  ) {
    return flow === "session"
      ? "session_outcome_unknown"
      : "order_outcome_unknown";
  }

  // Unknown 4xx responses are not safe to interpret as a confirmed failure.
  return flow === "session"
    ? "session_outcome_unknown"
    : "order_outcome_unknown";
}

/**
 * True when an outcome may have reached the upstream even though the BFF could
 * not read it. The route keeps its lock in this case.
 */
export function isAmbiguousCheckoutOutcomeCode(
  code: string | undefined,
): boolean {
  return (
    code === "session_outcome_unknown" || code === "order_outcome_unknown"
  );
}

export interface CheckoutLockRetentionInput {
  /** True only once the upstream mutation may have started. */
  mutationStarted: boolean;
  isApiError: boolean;
  code?: string;
}

/**
 * Decides whether a route may release its checkout lock. Any unexpected error
 * after a mutation may have started is treated as ambiguous and retains the
 * lock until expiry. Pre-mutation failures and known upstream rejections
 * release it.
 */
export function shouldRetainCheckoutLock(
  input: CheckoutLockRetentionInput,
): boolean {
  if (!input.mutationStarted) return false;
  if (!input.isApiError) return true;
  return (
    isAmbiguousCheckoutOutcomeCode(input.code) ||
    input.code === "internal_error"
  );
}
