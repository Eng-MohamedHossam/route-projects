import { NextResponse } from "next/server";

import { apiRequest } from "@/lib/api/client";
import { handleRouteError, publicCacheHeaders } from "@/lib/api/bff";
import type { ApiDataResponse, ProductDetail } from "@/types/api";

export async function GET(
  _request: Request,
  context: RouteContext<"/api/products/[id]">,
) {
  try {
    const { id } = await context.params;
    const response = await apiRequest<ApiDataResponse<ProductDetail>>({
      url: `/v1/products/${encodeURIComponent(id)}`,
      method: "GET",
    });

    return NextResponse.json(response, {
      headers: publicCacheHeaders(120),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
