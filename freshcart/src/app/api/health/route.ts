import { NextResponse } from "next/server";

import { apiRequest } from "@/lib/api/client";
import { noStoreHeaders } from "@/lib/api/bff";

export const dynamic = "force-dynamic";

/**
 * Lightweight upstream reachability probe. Never exposes tokens or internals.
 */
export async function GET() {
  try {
    await apiRequest({
      url: "/v1/products",
      method: "GET",
      params: { limit: 1 },
    });

    return NextResponse.json(
      { ok: true, upstream: "reachable" },
      { headers: noStoreHeaders() },
    );
  } catch {
    return NextResponse.json(
      { ok: false, upstream: "unreachable" },
      { status: 503, headers: noStoreHeaders() },
    );
  }
}
