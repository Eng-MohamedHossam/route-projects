interface CartLineLike {
  count: number;
  price: number;
}

interface CartLike {
  products: CartLineLike[];
}

function safeCount(value: unknown): number {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value > 0
    ? value
    : 0;
}

/** Total units in the cart. `numOfCartItems` counts distinct lines instead. */
export function cartItemCount(cart: CartLike | null | undefined): number {
  if (!cart?.products?.length) return 0;

  return cart.products.reduce(
    (total, item) => total + safeCount(item.count),
    0,
  );
}

/** Distinct product lines, matching the upstream `numOfCartItems` semantics. */
export function cartLineCount(cart: CartLike | null | undefined): number {
  return cart?.products?.length ?? 0;
}

/** Unit price multiplied by quantity for one cart line. */
export function cartLineTotal(
  item: CartLineLike | null | undefined,
): number {
  if (!item) return 0;

  const price =
    typeof item.price === "number" && Number.isFinite(item.price) && item.price >= 0
      ? item.price
      : 0;

  return price * safeCount(item.count);
}
