import { NextResponse } from "next/server";

import { ApiError } from "@/lib/api/client";
import { handleRouteError, publicCacheHeaders } from "@/lib/api/bff";
import { listEnvelope } from "@/lib/api/envelopes";
import { getCatalog } from "@/lib/catalog/catalog";
import { findCategory } from "@/lib/catalog/query";
import type { Subcategory } from "@/types/api";

function categoryIdOf(subcategory: Subcategory) {
  return typeof subcategory.category === "string"
    ? subcategory.category
    : subcategory.category._id;
}

export async function GET(
  _request: Request,
  context: RouteContext<"/api/categories/[id]/subcategories">,
) {
  try {
    const { id } = await context.params;
    const catalog = await getCatalog();
    const category = findCategory(catalog, id);

    if (!category) {
      throw new ApiError(404, "Category not found.", "not_found");
    }

    const subcategories = catalog.subcategories.filter(
      (subcategory) => categoryIdOf(subcategory) === category._id,
    );

    return NextResponse.json(listEnvelope(subcategories), {
      headers: publicCacheHeaders(300),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
