import Link from "next/link";
import { ArrowRight, ArrowUpRight, Sparkles } from "lucide-react";

import { CategoriesSection } from "@/components/home/categories-section";
import { FeaturedProductsSection } from "@/components/home/featured-products-section";
import { Hero } from "@/components/home/hero";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default function HomePage() {
  return (
    <main id="main-content">
      <Hero />
      <CategoriesSection />
      <FeaturedProductsSection />

      <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-[2rem] border border-border bg-secondary px-6 py-12 text-center sm:px-12 sm:py-16">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-[radial-gradient(circle_at_center,var(--sand),transparent_70%)]"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -bottom-28 -left-20 size-80 rounded-full bg-[radial-gradient(circle_at_center,rgb(185_72_28/0.12),transparent_70%)]"
          />

          <div className="relative mx-auto max-w-2xl">
            <p className="inline-flex items-center gap-2 text-[0.68rem] font-semibold tracking-[0.22em] text-terracotta uppercase">
              <Sparkles aria-hidden className="size-3.5" />
              Keep exploring
            </p>
            <h2 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
              The full catalogue is one click away.
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Browse every product, or start with a category and let the store
              unfold from there. Real data, clear prices, no detours.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Button asChild className="h-11 rounded-full px-6">
                <Link href="/products" prefetch={false}>
                  Shop all products
                  <ArrowRight aria-hidden className="size-4" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="h-11 rounded-full border-forest/20 bg-background/70 px-6"
              >
                <Link href="/categories" prefetch={false}>
                  Browse categories
                  <ArrowUpRight aria-hidden className="size-4" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
