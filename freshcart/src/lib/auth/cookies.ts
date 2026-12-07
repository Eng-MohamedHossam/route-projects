import "server-only";

import type { NextRequest, NextResponse } from "next/server";

import type { SessionUser } from "@/types/api";
import {
  SESSION_MAX_AGE_SECONDS,
  TOKEN_COOKIE,
  USER_COOKIE,
  type SessionHint,
} from "./constants";

const isProduction = process.env.NODE_ENV === "production";

const baseCookie = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: isProduction,
  path: "/",
};

function serializeHint(user: SessionUser): string {
  // The hint exists because the API has no profile endpoint and verifyToken
  // does not return email/phone. It is display metadata only; session.ts
  // applies it solely when its id matches the verified token.
  const hint: SessionHint = {
    id: user.id,
    name: user.name,
    role: user.role,
    ...(user.email ? { email: user.email } : {}),
    ...(user.phone ? { phone: user.phone } : {}),
  };
  return JSON.stringify(hint);
}

/**
 * Stores the upstream JWT and non-authoritative display metadata.
 * The metadata cookie is only ever a rendering hint; identity always comes
 * from a verified token (see lib/auth/session.ts).
 */
export function applySessionCookies(
  response: NextResponse,
  token: string,
  user: SessionUser,
) {
  response.cookies.set(TOKEN_COOKIE, token, {
    ...baseCookie,
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  response.cookies.set(USER_COOKIE, serializeHint(user), {
    ...baseCookie,
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function applyUserHint(response: NextResponse, user: SessionUser) {
  response.cookies.set(USER_COOKIE, serializeHint(user), {
    ...baseCookie,
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearSessionCookies(response: NextResponse) {
  response.cookies.set(TOKEN_COOKIE, "", { ...baseCookie, maxAge: 0 });
  response.cookies.set(USER_COOKIE, "", { ...baseCookie, maxAge: 0 });
}

/**
 * Parses the display-hint cookie defensively. Never use the result for
 * authorisation decisions.
 */
export function parseSessionHint(raw: string | undefined): SessionHint | null {
  if (!raw) return null;

  try {
    const value: unknown = JSON.parse(raw);
    if (
      typeof value !== "object" ||
      value === null ||
      typeof (value as SessionHint).id !== "string" ||
      typeof (value as SessionHint).name !== "string" ||
      typeof (value as SessionHint).role !== "string"
    ) {
      return null;
    }

    const hint = value as SessionHint;
    return {
      id: hint.id,
      name: hint.name,
      role: hint.role,
      ...(typeof hint.email === "string" ? { email: hint.email } : {}),
      ...(typeof hint.phone === "string" ? { phone: hint.phone } : {}),
    };
  } catch {
    return null;
  }
}

export function readSessionHint(request: NextRequest): SessionHint | null {
  return parseSessionHint(request.cookies.get(USER_COOKIE)?.value);
}
