import type { NextRequest } from "next/server";

import {
  handleRouteError,
  jsonOk,
  noStoreHeaders,
} from "@/lib/api/bff";
import { requireSession } from "@/lib/auth/session";
import { getSessionOrders } from "@/lib/orders/server";

/**
 * Session-scoped order history. The user id is derived from the verified JWT;
 * the over-permissive upstream global order endpoint is never called.
 */
export async function GET(request: NextRequest) {
  try {
    const session = await requireSession(request);
    const orders = await getSessionOrders(session.token, session.user.id);

    return jsonOk({ orders }, { headers: noStoreHeaders() });
  } catch (error) {
    return handleRouteError(error);
  }
}
