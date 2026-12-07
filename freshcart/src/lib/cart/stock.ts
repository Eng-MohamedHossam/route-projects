/**
 * Pure stock rules for cart mutations. No server-only imports, so these can be
 * compiled and exercised by the Node test runner.
 *
 * The upstream cart API accepts quantities above stock. These checks reduce
 * accidental overselling, but they cannot make concurrent requests atomic: the
 * catalogue snapshot can be stale and the API has no compare-and-set or stock
 * reservation.
 */

export interface StockProduct {
  quantity: number;
}

export type StockIssue =
  | "product_missing"
  | "stock_unavailable"
  | "out_of_stock"
  | "invalid_count"
  | "insufficient_stock";

export type StockCheck =
  | { ok: true; available: number }
  | {
      ok: false;
      reason: StockIssue;
      available?: number;
      requested?: number;
    };

/** Returns a usable, non-negative integer stock value, or null if unavailable. */
export function readAvailableStock(
  product: StockProduct | null | undefined,
): number | null {
  if (!product) return null;

  const value = product.quantity;
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    !Number.isInteger(value) ||
    value < 0
  ) {
    return null;
  }

  return value;
}

export function checkAddToCart(
  product: StockProduct | null | undefined,
  existingCount: number,
): StockCheck {
  if (!product) return { ok: false, reason: "product_missing" };

  const available = readAvailableStock(product);
  if (available === null) {
    return { ok: false, reason: "stock_unavailable" };
  }

  if (available === 0) {
    return { ok: false, reason: "out_of_stock", available };
  }

  if (
    !Number.isInteger(existingCount) ||
    existingCount < 0 ||
    !Number.isFinite(existingCount)
  ) {
    return { ok: false, reason: "stock_unavailable", available };
  }

  if (existingCount >= available) {
    return { ok: false, reason: "insufficient_stock", available };
  }

  return { ok: true, available };
}

export function checkQuantityChange(
  product: StockProduct | null | undefined,
  count: number,
): StockCheck {
  if (!product) return { ok: false, reason: "product_missing" };

  const available = readAvailableStock(product);
  if (available === null) {
    return { ok: false, reason: "stock_unavailable" };
  }

  if (available === 0) {
    return { ok: false, reason: "out_of_stock", available };
  }

  if (
    typeof count !== "number" ||
    !Number.isFinite(count) ||
    !Number.isInteger(count) ||
    count < 1
  ) {
    return { ok: false, reason: "invalid_count", available, requested: count };
  }

  if (count > available) {
    return {
      ok: false,
      reason: "insufficient_stock",
      available,
      requested: count,
    };
  }

  return { ok: true, available };
}
