import { NextResponse, type NextRequest } from "next/server";

import {
  changePasswordUpstream,
  signInUpstream,
} from "@/lib/api/auth";
import {
  assertSameOrigin,
  handleRouteError,
  readJsonBody,
} from "@/lib/api/bff";
import { applySessionCookies } from "@/lib/auth/cookies";
import { buildSessionFromToken } from "@/lib/auth/establish";
import { requireSession } from "@/lib/auth/session";
import { changePasswordSchema } from "@/lib/validation/auth";

export async function PUT(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const session = await requireSession(request);
    const body = await readJsonBody(request, changePasswordSchema);

    // The current password is verified upstream; this BFF never compares or
    // stores passwords itself.
    const upstream = await changePasswordUpstream(session.token, body);

    // `changeMyPassword` returns a token without name/role claims. Sign in
    // again with the new password to obtain a complete token; if that extra
    // call fails, the change itself still succeeded, so fall back to the token
    // the change endpoint returned.
    const email = upstream.user.email ?? session.user.email;
    let token = upstream.token;
    // Keep the role from the already-verified session. If the new token omits
    // the claim, falling back to a mutable login response would let profile
    // data influence authorization.
    const fallbackRole = session.user.role;

    if (email) {
      try {
        const fresh = await signInUpstream({
          email,
          password: body.password,
        });
        token = fresh.token;
      } catch {
        // Keep the change token. The session remains usable because it is
        // still verified upstream before any user is returned.
      }
    }

    const user = await buildSessionFromToken(token, {
      email,
      phone: session.user.phone,
      fallbackName: session.user.name,
      fallbackRole,
    });

    const response = NextResponse.json(
      { user },
      { headers: { "Cache-Control": "no-store" } },
    );

    // Replacing the HttpOnly cookie keeps the user signed in on this device.
    // Upstream has no JWT revocation endpoint, so previously issued tokens
    // remain valid until they expire; this is a cookie/session replacement,
    // not a logout-all-sessions feature.
    applySessionCookies(response, token, user);
    return response;
  } catch (error) {
    return handleRouteError(error);
  }
}
