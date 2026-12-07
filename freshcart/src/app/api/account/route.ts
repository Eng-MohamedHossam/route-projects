import { NextResponse, type NextRequest } from "next/server";

import { updateProfileUpstream } from "@/lib/api/auth";
import {
  assertSameOrigin,
  handleRouteError,
  jsonOk,
  readJsonBody,
} from "@/lib/api/bff";
import { applyUserHint } from "@/lib/auth/cookies";
import { requireSession } from "@/lib/auth/session";
import type { SessionUser } from "@/types/api";
import { updateProfileSchema } from "@/lib/validation/auth";

export async function PUT(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const session = await requireSession(request);
    const input = await readJsonBody(request, updateProfileSchema);

    // Upstream bug: `updateMe` returns 400 "E-mail already in use" when the
    // submitted email is the current one. Compare case-insensitively (the
    // client lowercases, the stored value may not) and omit an unchanged email.
    const payload = { ...input };
    if (
      payload.email &&
      session.user.email &&
      payload.email.toLowerCase() === session.user.email.toLowerCase()
    ) {
      delete payload.email;
    }

    // Nothing has changed, so avoid a pointless upstream mutation.
    if (Object.keys(payload).length === 0) {
      return jsonOk(
        { user: session.user },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const upstream = await updateProfileUpstream(session.token, payload);

    const email = upstream.user.email ?? payload.email ?? session.user.email;
    const phone = payload.phone ?? session.user.phone;

    const user: SessionUser = {
      id: session.user.id,
      name: upstream.user.name,
      // Authorization comes from the verified session token. A mutable profile
      // response must never be allowed to grant or change a role.
      role: session.user.role,
      ...(email ? { email } : {}),
      ...(phone ? { phone } : {}),
    };

    const response = NextResponse.json(
      { user },
      { headers: { "Cache-Control": "no-store" } },
    );
    // Refresh the display hint with the same verified id. It carries the new
    // name/email/phone for rendering only; identity still comes from the JWT.
    applyUserHint(response, user);
    return response;
  } catch (error) {
    return handleRouteError(error);
  }
}
