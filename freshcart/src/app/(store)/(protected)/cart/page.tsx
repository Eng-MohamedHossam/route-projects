import type { Metadata } from "next";

import { CartView } from "@/components/cart/cart-view";

export const metadata: Metadata = {
  title: "Your cart",
  description:
    "Review the items in your FreshCart cart, update quantities, and check current stock before checkout.",
};

export default function CartPage() {
  return (
    <main id="main-content">
      <section className="border-b border-border/70 bg-secondary/40">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <p className="text-[0.7rem] font-semibold tracking-[0.24em] text-terracotta uppercase">
            Shopping cart
          </p>
          <h1 className="mt-3 font-heading text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
            Your cart
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-forest/75">
            Quantities are checked against current stock whenever you add an
            item or change a quantity.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <CartView />
      </div>
    </main>
  );
}
