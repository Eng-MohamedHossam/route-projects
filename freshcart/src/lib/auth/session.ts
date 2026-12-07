import "server-only";

import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { cache } from "react";

import { verifyUpstreamToken } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { toSafeLog } from "@/lib/logging/safe-error";
import type { SessionUser, VerifyTokenResponse } from "@/types/api";
import { parseSessionHint, readSessionHint } from "./cookies";
import { TOKEN_COOKIE, USER_COOKIE } from "./constants";

export interface Session {
  token: string;
  user: SessionUser;
}

/**
 * Merges a verified token with the non-authoritative display hint.
 *
 * Identity and permissions always come from the token: `id` is the verified
 * subject and `role` is the verified claim (falling back to least privilege).
 * The hint may only improve display text, and only when its id matches the
 * verified user, so a tampered or stale cookie cannot change who the user is
 * or what they may do.
 */
function buildUser(
  decoded: VerifyTokenResponse["decoded"],
  hint: ReturnType<typeof parseSessionHint>,
): SessionUser {
  const sameUser = hint?.id === decoded.id;

  // Prefer the matching hint name so a name just saved through `updateMe`
  // survives even if the upstream token still carries the older claim.
  const name =
    (sameUser ? hint?.name : undefined) ?? decoded.name ?? "Account";

  return {
    id: decoded.id,
    name,
    // Never take the role from the display cookie: least privilege if the
    // verified token does not carry a role claim.
    role: decoded.role ?? "user",
    ...(sameUser && hint?.email ? { email: hint.email } : {}),
    ...(sameUser && hint?.phone ? { phone: hint.phone } : {}),
  };
}

async function resolveSession(
  token: string,
  hint: ReturnType<typeof parseSessionHint>,
): Promise<Session | null> {
  try {
    const verified = await verifyUpstreamToken(token);
    return { token, user: buildUser(verified.decoded, hint) };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

/**
 * Server Component / Server Function session reader.
 *
 * Always calls verifyToken. The fc_user cookie is only used to restore display
 * fields (email/phone) that the API does not return from verifyToken, and only
 * when its id matches the verified token id.
 */
export const getSession = cache(async (): Promise<Session | null> => {
  const store = await cookies();
  const token = store.get(TOKEN_COOKIE)?.value;
  if (!token) return null;

  try {
    return await resolveSession(
      token,
      parseSessionHint(store.get(USER_COOKIE)?.value),
    );
  } catch (error) {
    // Never log the raw error: Axios configs contain the upstream token.
    console.error("[session] Verification failed", toSafeLog(error));
    return null;
  }
});

/**
 * Route Handler session reader. Returns null for a missing/expired session but
 * still throws on upstream outages so the BFF can report a 502.
 */
export async function getRequestSession(
  request: NextRequest,
): Promise<Session | null> {
  const token = request.cookies.get(TOKEN_COOKIE)?.value;
  if (!token) return null;
  return resolveSession(token, readSessionHint(request));
}

/**
 * Route Handler session guard. Derives identity from the verified JWT only.
 * The client never supplies a user id for protected user-scoped operations.
 */
export async function requireSession(request: NextRequest): Promise<Session> {
  const token = request.cookies.get(TOKEN_COOKIE)?.value;
  if (!token) {
    throw new ApiError(401, "Please sign in to continue.", "unauthorized");
  }

  const session = await getRequestSession(request);
  if (!session) {
    throw new ApiError(
      401,
      "Your session has expired. Please sign in again.",
      "unauthorized",
    );
  }

  return session;
}
