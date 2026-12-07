import type { Metadata } from "next";

import { WishlistView } from "@/components/wishlist/wishlist-view";

export const metadata: Metadata = {
  title: "Your wishlist",
  description:
    "Keep track of the FreshCart products you want to buy later and move them to your cart when you are ready.",
};

export default function WishlistPage() {
  return (
    <main id="main-content">
      <section className="border-b border-border/70 bg-secondary/40">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <p className="text-[0.7rem] font-semibold tracking-[0.24em] text-terracotta uppercase">
            Saved for later
          </p>
          <h1 className="mt-3 font-heading text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
            Your wishlist
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-forest/75">
            Add saved products to your cart whenever you are ready. Stock is
            checked when an item is added to the cart.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <WishlistView />
      </div>
    </main>
  );
}
