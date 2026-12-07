import type { NextRequest } from "next/server";

import {
  addToWishlistUpstream,
  getWishlistUpstream,
} from "@/lib/api/wishlist";
import {
  assertSameOrigin,
  handleRouteError,
  jsonOk,
  noStoreHeaders,
  readJsonBody,
} from "@/lib/api/bff";
import { requireSession } from "@/lib/auth/session";
import { addToCartSchema } from "@/lib/validation/cart";

export async function GET(request: NextRequest) {
  try {
    const session = await requireSession(request);
    const wishlist = await getWishlistUpstream(session.token);
    return jsonOk(wishlist, { headers: noStoreHeaders() });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const session = await requireSession(request);
    const { productId } = await readJsonBody(request, addToCartSchema);
    const wishlist = await addToWishlistUpstream(session.token, productId);

    return jsonOk(wishlist, { headers: noStoreHeaders() });
  } catch (error) {
    return handleRouteError(error);
  }
}
