import { NextResponse, type NextRequest } from "next/server";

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

export async function GET(request: NextRequest) {
  try {
    const catalog = await getCatalog();
    const categoryRef = request.nextUrl.searchParams.get("category")?.trim();

    if (!categoryRef) {
      return NextResponse.json(listEnvelope(catalog.subcategories), {
        headers: publicCacheHeaders(300),
      });
    }

    const category = findCategory(catalog, categoryRef);
    const data = category
      ? catalog.subcategories.filter(
          (subcategory) => categoryIdOf(subcategory) === category._id,
        )
      : [];

    return NextResponse.json(listEnvelope(data), {
      headers: publicCacheHeaders(300),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
