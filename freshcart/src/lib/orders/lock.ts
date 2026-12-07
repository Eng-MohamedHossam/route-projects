/**
 * Process-local, best-effort checkout lock.
 *
 * Purpose: reduce accidental duplicate COD orders and duplicate Stripe sessions
 * from rapid double submissions or concurrent requests handled by this process.
 * COD and card-session creation share one per-user key, so the two flows cannot
 * run concurrently for the same account.
 *
 * Limits:
 * - It is not distributed. Replicas, serverless instances, and separate
 *   processes each have their own map, so cross-instance duplicates remain
 *   possible.
 * - Expiry only frees the key for a new request. It does not cancel or stop the
 *   upstream operation that held the previous lock. A stale request must never
 *   release a newer lock, which the acquisition-token check enforces.
 * - It is not an idempotency guarantee. An ambiguous upstream outcome keeps the
 *   lock until expiry to discourage a rapid retry, but the upstream operation
 *   may still have completed.
 */

export const CHECKOUT_LOCK_TTL_MS = 60 * 1000;

/**
 * Hard total deadline for the checkout critical section. It is deliberately
 * shorter than the lock TTL so the lock still covers the whole request. When
 * the deadline fires, the upstream call is aborted and the outcome is treated
 * as unknown; the upstream may still have completed the operation.
 */
export const CHECKOUT_REQUEST_DEADLINE_MS = 45 * 1000;
export const CHECKOUT_REQUEST_DEADLINE_MIN_MS = 1 * 1000;
export const CHECKOUT_REQUEST_DEADLINE_MAX_MS = CHECKOUT_REQUEST_DEADLINE_MS;

/**
 * Resolves the optional deployment override for the checkout deadline. The
 * value is clamped so configuration can shorten the deadline for testing but
 * can never lengthen it beyond the approved maximum.
 */
export function resolveCheckoutDeadlineMs(
  raw: string | number | null | undefined,
): number {
  if (raw === undefined || raw === null || raw === "") {
    return CHECKOUT_REQUEST_DEADLINE_MS;
  }

  const parsed = typeof raw === "number" ? raw : Number(raw);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return CHECKOUT_REQUEST_DEADLINE_MS;
  }

  return Math.min(
    CHECKOUT_REQUEST_DEADLINE_MAX_MS,
    Math.max(CHECKOUT_REQUEST_DEADLINE_MIN_MS, Math.floor(parsed)),
  );
}

interface LockEntry {
  token: string;
  expiresAt: number;
}

const locks = new Map<string, LockEntry>();

let localTokenCounter = 0;

function createToken(): string {
  if (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return globalThis.crypto.randomUUID();
  }

  localTokenCounter += 1;
  return `${Date.now().toString(36)}-${localTokenCounter.toString(36)}`;
}

function sweepExpired(now: number): void {
  for (const [key, entry] of locks) {
    if (entry.expiresAt <= now) locks.delete(key);
  }
}

/**
 * One key per verified user, shared by COD and card-session creation. The user
 * id always comes from the verified session, never from the client.
 */
export function checkoutLockKey(userId: string): string {
  return `checkout:${userId}`;
}

/**
 * Synchronous check-and-set. Returns a unique acquisition token, or null when a
 * live lock exists. The check and set happen in one event-loop turn.
 */
export function acquireCheckoutLock(
  key: string,
  now: number = Date.now(),
): string | null {
  sweepExpired(now);

  const current = locks.get(key);
  if (current && current.expiresAt > now) return null;

  const token = createToken();
  locks.set(key, { token, expiresAt: now + CHECKOUT_LOCK_TTL_MS });
  return token;
}

/**
 * Releases only the lock created by this token. A stale request whose TTL
 * expired cannot delete a lock acquired by a newer request.
 */
export function releaseCheckoutLock(key: string, token: string): boolean {
  const current = locks.get(key);
  if (!current || current.token !== token) return false;

  locks.delete(key);
  return true;
}

/**
 * Releases a lock after a checkout attempt. Ambiguous outcomes (timeout,
 * network failure, unreadable success body) retain the lock until its TTL
 * expires, so a rapid retry cannot create a duplicate while the upstream may
 * still be completing the operation.
 */
export function releaseCheckoutLockAfterOutcome(
  key: string,
  token: string,
  ambiguous: boolean,
): boolean {
  if (ambiguous) return false;
  return releaseCheckoutLock(key, token);
}

/** Hard deadline for the route's upstream calls. */
export function createCheckoutDeadline(
  ms: number = CHECKOUT_REQUEST_DEADLINE_MS,
): AbortSignal {
  return AbortSignal.timeout(ms);
}

/** Test-only helper. Not called by application code. */
export function resetCheckoutLocksForTests(): void {
  locks.clear();
}
