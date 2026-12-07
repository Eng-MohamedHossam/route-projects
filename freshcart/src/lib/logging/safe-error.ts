/**
 * Safe error logging.
 *
 * Never pass a raw error to `console` or an APM: Axios errors carry the full
 * request config (including the upstream `token` header), and an `ApiError`
 * may carry that Axios error as `cause`. This helper extracts only scalar,
 * non-secret fields and redacts credential-shaped text.
 *
 * Keep this module free of server-only imports so it can also be used by the
 * client error boundary and unit-tested directly.
 */

const MAX_MESSAGE_LENGTH = 300;

const JWT_PATTERN =
  /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\b/g;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const SECRET_ASSIGNMENT_PATTERN =
  /\b(token|authorization|password|passwd|secret|cookie|set-cookie|api[_-]?key)\b\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi;

export interface SafeErrorLog {
  name: string;
  status?: number;
  code?: string;
  message: string;
}

function redact(value: string): string {
  return value
    .replace(JWT_PATTERN, "[redacted-jwt]")
    .replace(BEARER_PATTERN, "Bearer [redacted]")
    .replace(
      SECRET_ASSIGNMENT_PATTERN,
      (_match, key: string) => `${key}=[redacted]`,
    )
    .slice(0, MAX_MESSAGE_LENGTH);
}

function readStatus(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined;

  const record = error as Record<string, unknown>;
  if (typeof record.status === "number") return record.status;

  const response = record.response;
  if (typeof response === "object" && response !== null) {
    const status = (response as Record<string, unknown>).status;
    if (typeof status === "number") return status;
  }

  return undefined;
}

function readCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;

  const code = (error as Record<string, unknown>).code;
  return typeof code === "string" ? code : undefined;
}

/**
 * Builds a log-safe representation of any thrown value.
 *
 * Deliberately excludes `stack`, `cause`, `config`, `headers`, `request`,
 * `response.data` and every other object-valued field.
 */
export function toSafeLog(error: unknown): SafeErrorLog {
  const isError = error instanceof Error;
  const name = isError && typeof error.name === "string" ? error.name : "UnknownError";
  const message = isError
    ? error.message
    : typeof error === "string"
      ? error
      : "Non-error value thrown";

  const status = readStatus(error);
  const code = readCode(error);

  return {
    name: redact(name),
    ...(status !== undefined ? { status } : {}),
    ...(code !== undefined ? { code: redact(code) } : {}),
    message: redact(message),
  };
}
