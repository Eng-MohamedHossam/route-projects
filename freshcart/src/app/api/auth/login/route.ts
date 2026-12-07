import { NextResponse, type NextRequest } from "next/server";

import { signInUpstream } from "@/lib/api/auth";
import {
  assertSameOrigin,
  handleRouteError,
  readJsonBody,
} from "@/lib/api/bff";
import { applySessionCookies } from "@/lib/auth/cookies";
import { buildSessionFromToken } from "@/lib/auth/establish";
import { loginSchema } from "@/lib/validation/auth";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const body = await readJsonBody(request, loginSchema);
    const upstream = await signInUpstream(body);

    const user = await buildSessionFromToken(upstream.token, {
      email: upstream.user.email,
      fallbackName: upstream.user.name,
      fallbackRole: upstream.user.role,
    });

    const response = NextResponse.json(
      { user },
      { headers: { "Cache-Control": "no-store" } },
    );
    applySessionCookies(response, upstream.token, user);
    return response;
  } catch (error) {
    return handleRouteError(error);
  }
}
