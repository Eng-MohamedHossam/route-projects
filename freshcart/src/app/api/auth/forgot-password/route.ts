import { NextResponse, type NextRequest } from "next/server";

import { forgotPasswordUpstream } from "@/lib/api/auth";
import {
  assertSameOrigin,
  handleRouteError,
  noStoreHeaders,
  readJsonBody,
} from "@/lib/api/bff";
import { ApiError } from "@/lib/api/client";
import { forgotPasswordSchema } from "@/lib/validation/auth";

/**
 * Constant response for both known and unknown emails. The upstream API
 * returns a 404 that echoes the submitted address for unknown users; that
 * response is never forwarded.
 */
const SAFE_MESSAGE =
  "If an account exists for that email, a reset code has been sent.";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const { email } = await readJsonBody(request, forgotPasswordSchema);
    await forgotPasswordUpstream(email);

    return NextResponse.json(
      { message: SAFE_MESSAGE },
      { headers: noStoreHeaders() },
    );
  } catch (error) {
    // Unknown email: behave exactly like a successful request.
    if (error instanceof ApiError && error.status === 404) {
      return NextResponse.json(
        { message: SAFE_MESSAGE },
        { headers: noStoreHeaders() },
      );
    }

    return handleRouteError(error);
  }
}
