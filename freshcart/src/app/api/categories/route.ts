import { NextResponse } from "next/server";

import { handleRouteError, publicCacheHeaders } from "@/lib/api/bff";
import { listEnvelope } from "@/lib/api/envelopes";
import { getCatalog } from "@/lib/catalog/catalog";

export async function GET() {
  try {
    const catalog = await getCatalog();
    return NextResponse.json(listEnvelope(catalog.categories), {
      headers: publicCacheHeaders(300),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
