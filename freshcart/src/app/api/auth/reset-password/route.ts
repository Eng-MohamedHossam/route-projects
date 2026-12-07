import { NextResponse, type NextRequest } from "next/server";

import { resetPasswordUpstream } from "@/lib/api/auth";
import {
  assertSameOrigin,
  handleRouteError,
  jsonError,
  noStoreHeaders,
  readJsonBody,
} from "@/lib/api/bff";
import { ApiError } from "@/lib/api/client";
import { clearSessionCookies } from "@/lib/auth/cookies";
import { resetPasswordSchema } from "@/lib/validation/auth";

const SAFE_SUCCESS_MESSAGE =
  "If an account exists for that email, the password has been reset.";

/**
 * The upstream returns a reset-code error (400) for a real account whose code
 * is missing, invalid, or expired, and a 404 for an unknown address. Both are
 * normalised to this identical response so the endpoint cannot be used to
 * enumerate accounts. Genuine validation errors (for example a bad password)
 * and upstream failures still pass through handleRouteError.
 */
const SAFE_CODE_ERROR = "Invalid or expired reset code. Please request a new one.";

function successResponse() {
  const response = NextResponse.json(
    { message: SAFE_SUCCESS_MESSAGE },
    { headers: noStoreHeaders() },
  );

  // Force a fresh sign-in with the new password.
  clearSessionCookies(response);
  return response;
}

function codeErrorResponse() {
  return jsonError(400, SAFE_CODE_ERROR, { code: "validation_error" });
}

export async function PUT(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const { email, newPassword } = await readJsonBody(
      request,
      resetPasswordSchema,
    );
    await resetPasswordUpstream(email, newPassword);

    return successResponse();
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 404) return codeErrorResponse();
      if (error.status === 400 && /reset code/i.test(error.message)) {
        return codeErrorResponse();
      }
    }

    return handleRouteError(error);
  }
}
