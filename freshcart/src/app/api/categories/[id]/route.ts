import { NextResponse } from "next/server";

import { ApiError } from "@/lib/api/client";
import { handleRouteError, publicCacheHeaders } from "@/lib/api/bff";
import { getCatalog } from "@/lib/catalog/catalog";
import { findCategory } from "@/lib/catalog/query";

export async function GET(
  _request: Request,
  context: RouteContext<"/api/categories/[id]">,
) {
  try {
    const { id } = await context.params;
    const catalog = await getCatalog();
    const category = findCategory(catalog, id);

    if (!category) {
      throw new ApiError(404, "Category not found.", "not_found");
    }

    return NextResponse.json(
      { data: category },
      { headers: publicCacheHeaders(300) },
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
