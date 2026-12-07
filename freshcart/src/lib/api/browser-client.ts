/**
 * Small JSON client for the app's BFF routes. Safe to import from client
 * components: it never receives or stores the session JWT.
 */
export class ApiClientError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly fieldErrors?: Record<string, string>;

  constructor(
    status: number,
    message: string,
    code?: string,
    fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

interface ErrorBody {
  message?: unknown;
  code?: unknown;
  fieldErrors?: unknown;
}

function readFieldErrors(value: unknown): Record<string, string> | undefined {
  if (typeof value !== "object" || value === null) return undefined;

  const entries = Object.entries(value).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string",
  );

  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...options,
      headers,
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new ApiClientError(
      0,
      "We couldn't reach the server. Check your connection and try again.",
      "network_error",
    );
  }

  const text = await response.text();
  let body: unknown = null;

  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  if (!response.ok) {
    const errorBody =
      typeof body === "object" && body !== null ? (body as ErrorBody) : null;
    const message =
      typeof errorBody?.message === "string"
        ? errorBody.message
        : "Something went wrong. Please try again.";

    throw new ApiClientError(
      response.status,
      message,
      typeof errorBody?.code === "string" ? errorBody.code : undefined,
      readFieldErrors(errorBody?.fieldErrors),
    );
  }

  return body as T;
}
