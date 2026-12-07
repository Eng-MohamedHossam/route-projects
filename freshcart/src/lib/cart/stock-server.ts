import "server-only";

import { ApiError } from "@/lib/api/client";
import { getCartUpstream } from "@/lib/api/cart";
import { getCatalog } from "@/lib/catalog/catalog";
import { findProduct } from "@/lib/catalog/query";
import { toSafeLog } from "@/lib/logging/safe-error";
import type { Product } from "@/types/api";
import {
  checkAddToCart,
  checkQuantityChange,
  type StockCheck,
} from "./stock";

function unavailableStockError(error?: unknown) {
  if (error) {
    console.error("[cart] Stock lookup failed", toSafeLog(error));
  }
  return new ApiError(
    503,
    "We couldn't verify stock right now. Please try again shortly.",
    "upstream_error",
    error ? { cause: error } : undefined,
  );
}

function unreadableCartError() {
  return new ApiError(
    503,
    "We couldn't verify your cart right now. Please try again.",
    "upstream_error",
  );
}

/** Looks up the product in the shared cached catalogue. */
export async function loadCatalogueProduct(
  productId: string,
): Promise<Product | null> {
  try {
    const catalog = await getCatalog();
    return findProduct(catalog, productId);
  } catch (error) {
    throw unavailableStockError(error);
  }
}

/**
 * Sums all cart lines for a product. Duplicate lines are unexpected, but summing
 * them fails safe if they ever occur.
 */
export async function loadExistingCartCount(
  token: string,
  productId: string,
): Promise<number> {
  const cart = await getCartUpstream(token);
  const lines = cart?.data?.products;

  if (!Array.isArray(lines)) throw unreadableCartError();

  let total = 0;
  for (const line of lines) {
    const lineProductId = line?.product?._id ?? line?.product?.id;
    if (lineProductId !== productId) continue;

    const count = line.count;
    if (
      typeof count !== "number" ||
      !Number.isFinite(count) ||
      !Number.isInteger(count) ||
      count < 0
    ) {
      throw unreadableCartError();
    }

    total += count;
  }

  return total;
}

function addStockError(result: Extract<StockCheck, { ok: false }>): ApiError {
  switch (result.reason) {
    case "product_missing":
      return new ApiError(
        404,
        "We couldn't find that product.",
        "not_found",
      );
    case "out_of_stock":
      return new ApiError(409, "This item is out of stock.", "conflict");
    case "insufficient_stock":
      return new ApiError(
        409,
        `You already have the maximum available quantity (${result.available ?? 0}).`,
        "conflict",
      );
    case "invalid_count":
    case "stock_unavailable":
      return unavailableStockError();
  }
}

function updateStockError(
  result: Extract<StockCheck, { ok: false }>,
): ApiError {
  switch (result.reason) {
    case "product_missing":
      return new ApiError(
        409,
        "This item is no longer available.",
        "conflict",
      );
    case "out_of_stock":
      return new ApiError(409, "This item is out of stock.", "conflict");
    case "insufficient_stock": {
      const available = result.available ?? 0;
      return new ApiError(
        409,
        `Only ${available} ${available === 1 ? "unit" : "units"} left in stock.`,
        "conflict",
      );
    }
    case "invalid_count":
      return new ApiError(400, "Quantity must be a whole number.", "bad_request");
    case "stock_unavailable":
      return unavailableStockError();
  }
}

/** Server-authoritative add-to-cart stock gate. Call before the upstream POST. */
export async function assertAddToCartAllowed(
  token: string,
  productId: string,
): Promise<void> {
  const product = await loadCatalogueProduct(productId);
  const existingCount = await loadExistingCartCount(token, productId);
  const result = checkAddToCart(product, existingCount);

  if (!result.ok) throw addStockError(result);
}

/** Server-authoritative quantity gate. Call before the upstream PUT. */
export async function assertQuantityChangeAllowed(
  productId: string,
  count: number,
): Promise<void> {
  const product = await loadCatalogueProduct(productId);
  const result = checkQuantityChange(product, count);

  if (!result.ok) throw updateStockError(result);
}
