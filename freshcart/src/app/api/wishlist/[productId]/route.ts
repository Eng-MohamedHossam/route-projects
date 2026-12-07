import type { NextRequest } from "next/server";

import { removeFromWishlistUpstream } from "@/lib/api/wishlist";
import { ApiError } from "@/lib/api/client";
import {
  assertSameOrigin,
  handleRouteError,
  jsonOk,
  noStoreHeaders,
} from "@/lib/api/bff";
import { requireSession } from "@/lib/auth/session";
import { parseProductId } from "@/lib/validation/cart";

interface WishlistItemRouteContext {
  params: Promise<{ productId: string }>;
}

function requireProductId(value: string): string {
  const productId = parseProductId(value);
  if (!productId) {
    throw new ApiError(400, "Invalid product id.", "validation_error", {
      fieldErrors: { productId: "Invalid product id." },
    });
  }
  return productId;
}

export async function DELETE(
  request: NextRequest,
  context: WishlistItemRouteContext,
) {
  try {
    assertSameOrigin(request);
    const session = await requireSession(request);
    const { productId: rawProductId } = await context.params;
    const productId = requireProductId(rawProductId);
    const wishlist = await removeFromWishlistUpstream(session.token, productId);

    return jsonOk(wishlist, { headers: noStoreHeaders() });
  } catch (error) {
    return handleRouteError(error);
  }
}
