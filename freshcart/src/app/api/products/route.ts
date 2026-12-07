import { NextResponse, type NextRequest } from "next/server";

import { handleRouteError, publicCacheHeaders } from "@/lib/api/bff";
import { getCatalog } from "@/lib/catalog/catalog";
import { parseCatalogQuery, queryCatalog } from "@/lib/catalog/query";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const catalog = await getCatalog();
    const query = parseCatalogQuery(request.nextUrl.searchParams);
    const result = queryCatalog(catalog, query);

    return NextResponse.json(result, {
      headers: publicCacheHeaders(60),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
