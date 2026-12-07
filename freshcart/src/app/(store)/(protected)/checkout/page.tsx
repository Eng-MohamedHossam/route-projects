import type { Metadata } from "next";

import { CheckoutView } from "@/components/checkout/checkout-view";

export const metadata: Metadata = {
  title: "Checkout",
  description:
    "Review your FreshCart order, enter a delivery address, and choose cash on delivery or secure card payment.",
};

export default function CheckoutPage() {
  return (
    <main id="main-content">
      <section className="border-b border-border/70 bg-secondary/40">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <p className="text-[0.7rem] font-semibold tracking-[0.24em] text-terracotta uppercase">
            Secure checkout
          </p>
          <h1 className="mt-3 font-heading text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
            Review and pay
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-forest/75">
            Confirm your delivery details and payment method. Tax and shipping
            are shown as estimates; the order confirmation is authoritative.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <CheckoutView />
      </div>
    </main>
  );
}
