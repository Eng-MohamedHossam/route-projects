import "server-only";

import axios, { type AxiosRequestConfig } from "axios";

import { env } from "@/lib/config/env";

export type ApiErrorCode =
  | "bad_request"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "validation_error"
  | "rate_limited"
  | "upstream_error"
  | "network_error"
  | "internal_error"
  | "checkout_in_progress"
  | "checkout_unavailable"
  | "session_outcome_unknown"
  | "order_outcome_unknown"
  | "cart_changed"
  | "stock_changed";

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly fieldErrors?: Record<string, string>;

  constructor(
    status: number,
    message: string,
    code: ApiErrorCode = "upstream_error",
    options?: { fieldErrors?: Record<string, string>; cause?: unknown },
  ) {
    super(message, { cause: options?.cause });
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fieldErrors = options?.fieldErrors;
  }
}

interface UpstreamErrorBody {
  message?: unknown;
  statusMsg?: unknown;
  errors?:
    | Array<{ msg?: unknown; param?: unknown }>
    | { msg?: unknown; param?: unknown };
}

function isTokenFailure(message: string | undefined) {
  return /token|logged in|login again/i.test(message ?? "");
}

function collectFieldErrors(body: UpstreamErrorBody | undefined) {
  if (!body?.errors) return undefined;

  const entries = Array.isArray(body.errors)
    ? body.errors
    : [body.errors];

  const fieldErrors: Record<string, string> = {};
  for (const entry of entries) {
    const param = typeof entry.param === "string" ? entry.param : "form";
    const msg = typeof entry.msg === "string" ? entry.msg : "Invalid value.";
    if (!fieldErrors[param]) fieldErrors[param] = msg;
  }

  return Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined;
}

/**
 * Converts an upstream/axios failure into a safe, client-facing ApiError.
 * Upstream internals, URLs and stack traces are never exposed.
 */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (axios.isAxiosError<UpstreamErrorBody>(error)) {
    const status = error.response?.status;
    const body = error.response?.data;
    const upstreamMessage =
      typeof body?.message === "string" ? body.message : undefined;
    const fieldErrors = collectFieldErrors(body);

    if (!status) {
      if (
        error.code === "ECONNABORTED" ||
        error.code === "ETIMEDOUT" ||
        error.code === "ERR_CANCELED"
      ) {
        return new ApiError(
          504,
          "The store service took too long to respond. Please try again.",
          "upstream_error",
          { cause: error },
        );
      }
      return new ApiError(
        502,
        "We couldn't reach the store service. Please try again shortly.",
        "network_error",
        { cause: error },
      );
    }

    if (status === 400 || status === 422) {
      return new ApiError(
        400,
        upstreamMessage ?? "Please check the submitted information.",
        "validation_error",
        { fieldErrors, cause: error },
      );
    }

    if (status === 401) {
      return new ApiError(
        401,
        isTokenFailure(upstreamMessage)
          ? "Your session has expired. Please sign in again."
          : (upstreamMessage ?? "Incorrect email or password."),
        "unauthorized",
        { cause: error },
      );
    }

    if (status === 403) {
      return new ApiError(
        403,
        upstreamMessage ?? "You do not have permission to do that.",
        "forbidden",
        { cause: error },
      );
    }

    if (status === 404) {
      return new ApiError(
        404,
        upstreamMessage ?? "We couldn't find what you were looking for.",
        "not_found",
        { cause: error },
      );
    }

    if (status === 409) {
      return new ApiError(
        409,
        upstreamMessage ?? "That record already exists.",
        "conflict",
        { cause: error },
      );
    }

    if (status === 429) {
      return new ApiError(
        429,
        "Too many attempts. Please wait a moment and try again.",
        "rate_limited",
        { cause: error },
      );
    }

    return new ApiError(
      status >= 500 ? 502 : status,
      "The store service is unavailable right now. Please try again.",
      "upstream_error",
      { cause: error },
    );
  }

  return new ApiError(
    500,
    "Something went wrong. Please try again.",
    "internal_error",
    { cause: error },
  );
}

/**
 * Server-only Axios client for the Route API.
 * The JWT is passed explicitly and never stored on the instance.
 */
const http = axios.create({
  baseURL: `${env.API_BASE_URL}/api`,
  timeout: 20_000,
  headers: { Accept: "application/json" },
});

export async function apiRequest<T>(
  config: AxiosRequestConfig,
  token?: string,
): Promise<T> {
  try {
    const response = await http.request<T>({
      ...config,
      headers: {
        ...config.headers,
        ...(token ? { token } : {}),
      },
    });

    return response.data;
  } catch (error) {
    throw toApiError(error);
  }
}

export interface ApiResponseWithMeta<T> {
  data: T;
  /** Upstream `Date` header used as the checkout correlation clock. */
  dateHeader: string | null;
}

/**
 * Same as apiRequest, plus response headers. Used for checkout-session creation
 * so the BFF can use the upstream clock for order matching. Headers are never
 * returned to the browser.
 */
export async function apiRequestWithMeta<T>(
  config: AxiosRequestConfig,
  token?: string,
): Promise<ApiResponseWithMeta<T>> {
  try {
    const response = await http.request<T>({
      ...config,
      headers: {
        ...config.headers,
        ...(token ? { token } : {}),
      },
    });

    const headers = response.headers as unknown as {
      get?: (name: string) => unknown;
      date?: unknown;
    };
    const rawDate =
      typeof headers.get === "function" ? headers.get("date") : headers.date;

    return {
      data: response.data,
      dateHeader: typeof rawDate === "string" ? rawDate : null,
    };
  } catch (error) {
    throw toApiError(error);
  }
}
