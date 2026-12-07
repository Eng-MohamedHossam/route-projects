import type { Order } from "@/types/api";

export type PaymentState = "cash" | "paid" | "pending" | "unpaid";

export interface PaymentSummary {
  state: PaymentState;
  label: string;
  description: string;
  /** True only when the store itself has confirmed the payment. */
  confirmed: boolean;
}

export function getPaymentSummary(
  order: Pick<Order, "paymentMethodType" | "isPaid">,
): PaymentSummary {
  if (order.paymentMethodType === "cash") {
    return {
      state: "cash",
      label: "Cash on delivery",
      description: "Pay the courier when your order arrives.",
      confirmed: false,
    };
  }

  if (order.isPaid) {
    return {
      state: "paid",
      label: "Paid",
      description: "Payment confirmed by the store.",
      confirmed: true,
    };
  }

  return {
    state: "pending",
    label: "Payment pending",
    description:
      "We are waiting for the payment provider to confirm this order.",
    confirmed: false,
  };
}

/**
 * A Stripe redirect is never proof of payment. Only an order returned by the
 * store with paymentMethodType "card" and isPaid === true counts as settled.
 */
export function isCardPaymentConfirmed(
  order: Pick<Order, "paymentMethodType" | "isPaid">,
): boolean {
  return order.paymentMethodType === "card" && order.isPaid === true;
}

/**
 * Finds a confirmed card payment, optionally restricted to orders created after
 * the checkout session was started. Used by the Stripe success page.
 */
export function findConfirmedCardPayment(
  orders: Order[],
  options?: { since?: number },
): Order | null {
  return (
    orders.find((order) => {
      if (!isCardPaymentConfirmed(order)) return false;
      if (!options?.since) return true;
      const createdAt = Date.parse(order.createdAt);
      return Number.isFinite(createdAt) && createdAt >= options.since;
    }) ?? null
  );
}
