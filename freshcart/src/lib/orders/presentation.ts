/**
 * Pure order presentation helpers.
 *
 * This module deliberately has no imports so it can be compiled and exercised
 * directly by the Node test runner. It never fetches data and never decides
 * authorisation on its own: `findOwnedOrder` is a defence-in-depth lookup over
 * the already session-scoped order list produced by `getSessionOrders`.
 *
 * Pricing rules:
 * - The store provides `taxPrice`, `shippingPrice`, and `totalOrderPrice`.
 * - It does not provide a line-item subtotal, so the subtotal is calculated
 *   from the API-provided `cartItems[].price` and `cartItems[].count`.
 * - Callers must label that subtotal as calculated. `reconciled` reports
 *   whether the calculated components add up to the store's total, and the
 *   store's total always remains the authoritative value.
 */

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** The only remote image host configured in `next.config.ts`. */
const ALLOWED_IMAGE_HOST = "ecommerce.routemisr.com";

export interface OrderOwnerShape {
  user?: { _id?: unknown } | string | null;
}

export interface OrderProductShape {
  _id?: unknown;
  id?: unknown;
  title?: unknown;
  imageCover?: unknown;
}

export interface OrderItemShape {
  _id?: unknown;
  count?: unknown;
  price?: unknown;
  product?: OrderProductShape | null;
}

export interface OrderPresentationShape extends OrderOwnerShape {
  _id?: unknown;
  createdAt?: unknown;
  paymentMethodType?: unknown;
  isPaid?: unknown;
  isDelivered?: unknown;
  taxPrice?: unknown;
  shippingPrice?: unknown;
  totalOrderPrice?: unknown;
  cartItems?: unknown;
}

export interface OrderLine {
  key: string;
  productId: string | null;
  productHref: string | null;
  title: string;
  image: string | null;
  quantity: number;
  unitPrice: number | null;
  lineTotal: number | null;
}

export interface OrderPricing {
  lines: OrderLine[];
  itemCount: number;
  /** Calculated from line items; null unless every returned line has a price. */
  subtotal: number | null;
  tax: number | null;
  shipping: number | null;
  /** The store's authoritative total. */
  total: number | null;
  /** True only when every pricing component is available. */
  componentsKnown: boolean;
  /** True only when the calculated components match the store total exactly. */
  reconciled: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readObjectId(value: unknown): string | null {
  return typeof value === "string" && OBJECT_ID.test(value) ? value : null;
}

function readMoney(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return Math.round(value * 100) / 100;
}

function readCount(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value > 0
    ? value
    : 0;
}

function toCents(value: number): number {
  return Math.round(value * 100);
}

export function isOrderId(value: unknown): value is string {
  return typeof value === "string" && OBJECT_ID.test(value);
}

export function getOrderOwnerId(order: OrderOwnerShape): string | null {
  const user = order?.user;
  if (!user) return null;
  if (typeof user === "string") return user;
  return typeof user._id === "string" ? user._id : null;
}

/**
 * The upstream order-detail endpoint does not enforce ownership. Every order
 * read must be checked against the id from the verified session.
 */
export function isOrderOwnedBy(
  order: OrderOwnerShape,
  sessionUserId: string,
): boolean {
  const ownerId = getOrderOwnerId(order);
  return ownerId !== null && ownerId === sessionUserId;
}

/**
 * Finds an order in an already session-scoped list. A malformed id, a missing
 * order, and another user's order all return null, so callers can map them to
 * the same not-found behaviour.
 */
export function findOwnedOrder<T extends OrderOwnerShape & { _id?: unknown }>(
  orders: readonly T[],
  orderId: string,
  sessionUserId: string,
): T | null {
  if (!isOrderId(orderId)) return null;

  return (
    orders.find(
      (order) =>
        order._id === orderId && isOrderOwnedBy(order, sessionUserId),
    ) ?? null
  );
}

/**
 * Only returns image URLs that `next/image` is configured to load: the
 * documented catalogue host or a local absolute path. Anything else falls back
 * to the existing "image unavailable" placeholder.
 */
export function safeProductImage(value: unknown): string | null {
  const source = readString(value);
  if (!source) return null;

  if (source.startsWith("/") && !source.startsWith("//")) return source;

  try {
    const url = new URL(source);
    if (url.protocol === "https:" && url.hostname === ALLOWED_IMAGE_HOST) {
      return source;
    }
  } catch {
    // Not an absolute URL; fall through to the placeholder.
  }

  return null;
}

export function presentOrderItems(
  order: OrderPresentationShape,
): OrderLine[] {
  if (!Array.isArray(order.cartItems)) return [];

  return order.cartItems.map((rawItem, index) => {
    const item: OrderItemShape = isRecord(rawItem)
      ? (rawItem as OrderItemShape)
      : {};
    const product = isRecord(item.product)
      ? (item.product as OrderProductShape)
      : {};

    const productId =
      readObjectId(product._id) ?? readObjectId(product.id) ?? null;
    const quantity = readCount(item.count);
    const unitPrice = readMoney(item.price);
    const lineTotal =
      quantity > 0 && unitPrice !== null
        ? Math.round(quantity * unitPrice * 100) / 100
        : null;

    return {
      key: `line-${index}`,
      productId,
      productHref: productId ? `/products/${productId}` : null,
      title: readString(product.title) ?? "Product",
      image: safeProductImage(product.imageCover),
      quantity,
      unitPrice,
      lineTotal,
    };
  });
}

export function orderItemCount(order: OrderPresentationShape): number {
  return presentOrderItems(order).reduce(
    (total, line) => total + line.quantity,
    0,
  );
}

export function buildOrderPricing(
  order: OrderPresentationShape,
): OrderPricing {
  const lines = presentOrderItems(order);
  const itemCount = lines.reduce((total, line) => total + line.quantity, 0);

  const allLineTotalsKnown =
    lines.length > 0 && lines.every((line) => line.lineTotal !== null);
  const subtotal = allLineTotalsKnown
    ? Math.round(
        lines.reduce((total, line) => total + (line.lineTotal ?? 0), 0) * 100,
      ) / 100
    : null;

  const tax = readMoney(order.taxPrice);
  const shipping = readMoney(order.shippingPrice);
  const total = readMoney(order.totalOrderPrice);

  const componentsKnown =
    subtotal !== null &&
    tax !== null &&
    shipping !== null &&
    total !== null;

  const reconciled =
    componentsKnown &&
    toCents(subtotal) + toCents(tax) + toCents(shipping) === toCents(total);

  return {
    lines,
    itemCount,
    subtotal,
    tax,
    shipping,
    total,
    componentsKnown,
    reconciled,
  };
}

export function paymentMethodLabel(order: OrderPresentationShape): string {
  if (order.paymentMethodType === "card") return "Card";
  if (order.paymentMethodType === "cash") return "Cash on delivery";
  return "Payment method unavailable";
}

/**
 * Payment status is kept separate from the payment method. In particular, a
 * cash order is "Pay on delivery", never "Paid", because the store has not
 * confirmed a payment.
 */
export function paymentStatusLabel(order: OrderPresentationShape): string {
  if (order.paymentMethodType === "cash") return "Pay on delivery";

  if (order.paymentMethodType === "card") {
    if (order.isPaid === true) return "Paid";
    if (order.isPaid === false) return "Payment pending";
    return "Payment status unavailable";
  }

  return "Payment status unavailable";
}

/** No separate order-status field exists upstream. */
export function deliveryStatusLabel(order: OrderPresentationShape): string {
  if (order.isDelivered === true) return "Delivered";
  if (order.isDelivered === false) return "Not delivered";
  return "Delivery status unavailable";
}

const orderDateFormatter = new Intl.DateTimeFormat("en-EG", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Cairo",
});

export function formatOrderDate(value: unknown): string {
  if (typeof value !== "string") return "Date unavailable";
  const parsed = Date.parse(value);
  return Number.isFinite(parsed)
    ? orderDateFormatter.format(parsed)
    : "Date unavailable";
}
