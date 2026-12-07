import { NextResponse, type NextRequest } from "next/server";

import { apiRequest } from "@/lib/api/client";
import {
  assertSameOrigin,
  handleRouteError,
  noStoreHeaders,
  publicCacheHeaders,
  readJsonBody,
} from "@/lib/api/bff";
import { requireSession } from "@/lib/auth/session";
import { createReviewSchema } from "@/lib/validation/reviews";
import type { ApiDataResponse, ApiListResponse, Review } from "@/types/api";

function pageParam(value: string | null, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : fallback;
}

export async function GET(
  request: NextRequest,
  context: RouteContext<"/api/products/[id]/reviews">,
) {
  try {
    const { id } = await context.params;
    const page = pageParam(request.nextUrl.searchParams.get("page"), 1);
    const limit = Math.min(
      50,
      pageParam(request.nextUrl.searchParams.get("limit"), 10),
    );

    const response = await apiRequest<ApiListResponse<Review>>({
      url: `/v1/products/${encodeURIComponent(id)}/reviews`,
      method: "GET",
      params: { page, limit },
    });

    return NextResponse.json(response, {
      headers: publicCacheHeaders(60),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(
  request: NextRequest,
  context: RouteContext<"/api/products/[id]/reviews">,
) {
  try {
    assertSameOrigin(request);
    const session = await requireSession(request);
    const { id } = await context.params;
    const body = await readJsonBody(request, createReviewSchema);

    const response = await apiRequest<ApiDataResponse<Review>>(
      {
        url: `/v1/products/${encodeURIComponent(id)}/reviews`,
        method: "POST",
        data: body,
      },
      session.token,
    );

    return NextResponse.json(response, {
      status: 201,
      headers: noStoreHeaders(),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
