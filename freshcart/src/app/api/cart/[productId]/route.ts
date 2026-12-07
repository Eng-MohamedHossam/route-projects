import type { NextRequest } from "next/server";

import {
  removeCartItemUpstream,
  updateCartItemUpstream,
} from "@/lib/api/cart";
import { ApiError } from "@/lib/api/client";
import {
  assertSameOrigin,
  handleRouteError,
  jsonOk,
  noStoreHeaders,
  readJsonBody,
} from "@/lib/api/bff";
import { requireSession } from "@/lib/auth/session";
import { assertQuantityChangeAllowed } from "@/lib/cart/stock-server";
import {
  parseProductId,
  updateCartItemSchema,
} from "@/lib/validation/cart";

interface CartItemRouteContext {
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

export async function PUT(
  request: NextRequest,
  context: CartItemRouteContext,
) {
  try {
    assertSameOrigin(request);
    const session = await requireSession(request);
    const { productId: rawProductId } = await context.params;
    const productId = requireProductId(rawProductId);
    const { count } = await readJsonBody(request, updateCartItemSchema);

    await assertQuantityChangeAllowed(productId, count);
    const cart = await updateCartItemUpstream(session.token, productId, count);

    return jsonOk(cart, { headers: noStoreHeaders() });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: CartItemRouteContext,
) {
  try {
    assertSameOrigin(request);
    const session = await requireSession(request);
    const { productId: rawProductId } = await context.params;
    const productId = requireProductId(rawProductId);
    const cart = await removeCartItemUpstream(session.token, productId);

    return jsonOk(cart, { headers: noStoreHeaders() });
  } catch (error) {
    return handleRouteError(error);
  }
}
