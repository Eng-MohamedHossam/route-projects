import type { Metadata } from "next";

import { OrdersView } from "@/components/orders/orders-view";

export const metadata: Metadata = {
  title: "Your orders",
  description:
    "Review your FreshCart order history, payment status, and delivery progress.",
  robots: { index: false, follow: false },
};

export default function AllOrdersPage() {
  return (
    <main id="main-content">
      <section className="border-b border-border/70 bg-secondary/40">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <p className="text-[0.7rem] font-semibold tracking-[0.24em] text-terracotta uppercase">
            Order history
          </p>
          <h1 className="mt-3 font-heading text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
            Your orders
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-forest/75">
            Payment confirmation here is a careful match against the store&apos;s
            order data, not proof of a specific payment-provider session.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <OrdersView />
      </div>
    </main>
  );
}
