import "server-only";

import { apiRequest } from "@/lib/api/client";
import type {
  AuthResponse,
  VerifyTokenResponse,
} from "@/types/api";

export interface SignUpPayload {
  name: string;
  email: string;
  password: string;
  rePassword: string;
  phone: string;
}

export interface SignInPayload {
  email: string;
  password: string;
}

export function signUpUpstream(payload: SignUpPayload) {
  return apiRequest<AuthResponse>({
    url: "/v1/auth/signup",
    method: "POST",
    data: payload,
  });
}

export function signInUpstream(payload: SignInPayload) {
  return apiRequest<AuthResponse>({
    url: "/v1/auth/signin",
    method: "POST",
    data: payload,
  });
}

/**
 * The only source of truth for identity. A cookie's presence or contents are
 * never trusted without this upstream verification.
 */
export function verifyUpstreamToken(token: string) {
  return apiRequest<VerifyTokenResponse>(
    { url: "/v1/auth/verifyToken", method: "GET" },
    token,
  );
}

export function forgotPasswordUpstream(email: string) {
  return apiRequest<{ statusMsg?: string; message: string }>({
    url: "/v1/auth/forgotPasswords",
    method: "POST",
    data: { email },
  });
}

export function verifyResetCodeUpstream(resetCode: string) {
  return apiRequest<{ status?: string; message: string }>({
    url: "/v1/auth/verifyResetCode",
    method: "POST",
    data: { resetCode },
  });
}

export function resetPasswordUpstream(email: string, newPassword: string) {
  return apiRequest<{ message: string }>({
    url: "/v1/auth/resetPassword",
    method: "PUT",
    data: { email, newPassword },
  });
}

export interface ChangePasswordPayload {
  currentPassword: string;
  password: string;
  rePassword: string;
}

/**
 * Changes the signed-in user's password. The upstream returns a fresh token;
 * it also does not revoke the previous token, so callers must treat this as a
 * session replacement rather than a global sign-out.
 */
export function changePasswordUpstream(
  token: string,
  payload: ChangePasswordPayload,
) {
  return apiRequest<AuthResponse>(
    {
      url: "/v1/users/changeMyPassword",
      method: "PUT",
      data: payload,
    },
    token,
  );
}

export interface UpdateProfilePayload {
  name?: string;
  email?: string;
  phone?: string;
}

/**
 * Updates profile fields. Callers must omit an unchanged email: the upstream
 * rejects it with "E-mail already in use" even though it is the current value.
 */
export function updateProfileUpstream(
  token: string,
  payload: UpdateProfilePayload,
) {
  return apiRequest<{ message: string; user: AuthResponse["user"] }>(
    {
      url: "/v1/users/updateMe/",
      method: "PUT",
      data: payload,
    },
    token,
  );
}
