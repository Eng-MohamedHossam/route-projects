import type { NextRequest } from "next/server";

import {
  addToCartUpstream,
  clearCartUpstream,
  getCartUpstream,
} from "@/lib/api/cart";
import {
  assertSameOrigin,
  handleRouteError,
  jsonOk,
  noStoreHeaders,
  readJsonBody,
} from "@/lib/api/bff";
import { requireSession } from "@/lib/auth/session";
import { assertAddToCartAllowed } from "@/lib/cart/stock-server";
import { addToCartSchema } from "@/lib/validation/cart";

export async function GET(request: NextRequest) {
  try {
    const session = await requireSession(request);
    const cart = await getCartUpstream(session.token);
    return jsonOk(cart, { headers: noStoreHeaders() });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const session = await requireSession(request);
    const { productId } = await readJsonBody(request, addToCartSchema);

    // Stock is checked before the upstream mutation. The upstream accepts
    // quantities above stock and has no atomic reservation.
    await assertAddToCartAllowed(session.token, productId);
    const cart = await addToCartUpstream(session.token, productId);

    return jsonOk(cart, { headers: noStoreHeaders() });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const session = await requireSession(request);
    const cart = await clearCartUpstream(session.token);
    return jsonOk(cart, { headers: noStoreHeaders() });
  } catch (error) {
    return handleRouteError(error);
  }
}
