import { NextResponse, type NextRequest } from "next/server";

import { verifyResetCodeUpstream } from "@/lib/api/auth";
import {
  assertSameOrigin,
  handleRouteError,
  readJsonBody,
} from "@/lib/api/bff";
import { verifyResetCodeSchema } from "@/lib/validation/auth";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const { resetCode } = await readJsonBody(request, verifyResetCodeSchema);
    const upstream = await verifyResetCodeUpstream(resetCode);

    return NextResponse.json(
      { message: upstream.message },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleRouteError(error);
  }
}
