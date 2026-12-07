import "server-only";

import { verifyUpstreamToken } from "@/lib/api/auth";
import type { SessionUser, UserRole } from "@/types/api";

/**
 * Builds a session user from a freshly issued token. The token is verified
 * upstream; its payload is never trusted on its own.
 *
 * Some upstream tokens (notably the one returned by changeMyPassword) omit the
 * `name` and `role` claims, so callers can supply verified fallbacks.
 */
export async function buildSessionFromToken(
  token: string,
  options?: {
    email?: string;
    phone?: string;
    fallbackName?: string;
    fallbackRole?: UserRole;
  },
): Promise<SessionUser> {
  const verified = await verifyUpstreamToken(token);

  return {
    id: verified.decoded.id,
    name: verified.decoded.name ?? options?.fallbackName ?? "Account",
    role: verified.decoded.role ?? options?.fallbackRole ?? "user",
    ...(options?.email ? { email: options.email } : {}),
    ...(options?.phone ? { phone: options.phone } : {}),
  };
}
