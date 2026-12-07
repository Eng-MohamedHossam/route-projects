import { NextResponse, type NextRequest } from "next/server";

import { assertSameOrigin, handleRouteError } from "@/lib/api/bff";
import { clearSessionCookies } from "@/lib/auth/cookies";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const response = NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
    clearSessionCookies(response);
    return response;
  } catch (error) {
    return handleRouteError(error);
  }
}
