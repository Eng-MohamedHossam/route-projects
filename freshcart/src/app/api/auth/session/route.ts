import { NextResponse, type NextRequest } from "next/server";

import { handleRouteError, noStoreHeaders } from "@/lib/api/bff";
import { clearSessionCookies } from "@/lib/auth/cookies";
import { TOKEN_COOKIE } from "@/lib/auth/constants";
import { getRequestSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const session = await getRequestSession(request);
    const response = NextResponse.json(
      { user: session?.user ?? null },
      { headers: noStoreHeaders() },
    );

    if (!session && request.cookies.has(TOKEN_COOKIE)) {
      clearSessionCookies(response);
    }

    return response;
  } catch (error) {
    return handleRouteError(error);
  }
}
