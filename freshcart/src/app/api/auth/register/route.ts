import { NextResponse, type NextRequest } from "next/server";

import { signUpUpstream } from "@/lib/api/auth";
import {
  assertSameOrigin,
  handleRouteError,
  readJsonBody,
} from "@/lib/api/bff";
import { applySessionCookies } from "@/lib/auth/cookies";
import { buildSessionFromToken } from "@/lib/auth/establish";
import { registerSchema } from "@/lib/validation/auth";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const body = await readJsonBody(request, registerSchema);
    const upstream = await signUpUpstream(body);

    const user = await buildSessionFromToken(upstream.token, {
      email: body.email,
      phone: body.phone,
      fallbackName: body.name,
      fallbackRole: upstream.user.role,
    });

    const response = NextResponse.json(
      { user },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
    applySessionCookies(response, upstream.token, user);
    return response;
  } catch (error) {
    return handleRouteError(error);
  }
}
