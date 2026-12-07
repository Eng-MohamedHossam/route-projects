import { NextResponse } from "next/server";

import { ApiError } from "@/lib/api/client";
import { handleRouteError, publicCacheHeaders } from "@/lib/api/bff";
import { getCatalog } from "@/lib/catalog/catalog";
import { findBrand } from "@/lib/catalog/query";

export async function GET(
  _request: Request,
  context: RouteContext<"/api/brands/[id]">,
) {
  try {
    const { id } = await context.params;
    const catalog = await getCatalog();
    const brand = findBrand(catalog, id);

    if (!brand) {
      throw new ApiError(404, "Brand not found.", "not_found");
    }

    return NextResponse.json(
      { data: brand },
      { headers: publicCacheHeaders(300) },
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
