import type { ApiListResponse } from "@/types/api";

/**
 * Wraps an in-memory collection in the Route API's list envelope so clients can
 * use one response shape for both upstream and locally filtered data.
 */
export function listEnvelope<T>(data: T[]): ApiListResponse<T> {
  return {
    results: data.length,
    metadata: {
      currentPage: 1,
      numberOfPages: 1,
      limit: Math.max(data.length, 1),
    },
    data,
  };
}
