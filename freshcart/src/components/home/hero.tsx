import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Sparkles,
  Star,
} from "lucide-react";

import { ProductImage } from "@/components/shared/product-image";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCatalog } from "@/lib/catalog/catalog";
import { formatPrice } from "@/lib/format";
import { toSafeLog } from "@/lib/logging/safe-error";
import type { Product } from "@/types/api";

const heroPoints = [
  "Real catalogue data",
  "Clear EGP pricing",
  "Thoughtful, calm browsing",
] as const;

function HeroArtworkFallback() {
  return (
    <div className="relative mx-auto flex aspect-square w-full max-w-md items-center justify-center overflow-hidden rounded-[2rem] border border-cream/10 bg-[radial-gradient(circle_at_30%_20%,rgb(247_243_232/0.16),transparent_60%)]">
      <div className="text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-cream/10 text-[#e8b27a]">
          <Sparkles aria-hidden className="size-7" />
        </span>
        <p className="mt-5 font-heading text-2xl font-semibold text-cream">
          A catalogue worth exploring
        </p>
        <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-cream/60">
          Browse the full collection while we reconnect to the store service.
        </p>
        <Button
          asChild
          variant="secondary"
          className="mt-6 h-10 rounded-full px-5"
        >
          <Link href="/products" prefetch={false}>
            Open the catalogue
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </Button>
      </div>
    </div>
  );
}

function HeroShowcaseSkeleton() {
  return (
    <div
      className="mx-auto w-full max-w-md rounded-[2rem] bg-cream/10 p-3"
      aria-label="Loading featured product"
      role="status"
    >
      <Skeleton className="aspect-square w-full rounded-[1.5rem] bg-cream/10" />
      <div className="px-3 py-4">
        <Skeleton className="h-2.5 w-24 rounded-full bg-cream/10" />
        <Skeleton className="mt-3 h-5 w-3/4 rounded-full bg-cream/10" />
        <Skeleton className="mt-2 h-5 w-1/2 rounded-full bg-cream/10" />
      </div>
      <span className="sr-only">Loading featured product…</span>
    </div>
  );
}

async function HeroShowcase() {
  let product: Product | undefined;

  try {
    const catalog = await getCatalog();
    product = catalog.products
      .filter((item) => Boolean(item.imageCover))
      .sort(
        (a, b) =>
          b.ratingsAverage - a.ratingsAverage ||
          b.sold - a.sold ||
          a.title.localeCompare(b.title),
      )[0];
  } catch (error) {
    console.error("[home] Featured product unavailable", toSafeLog(error));
    return <HeroArtworkFallback />;
  }

  if (!product) return <HeroArtworkFallback />;

  return (
    <div className="relative mx-auto w-full max-w-md">
      <div
        aria-hidden
        className="absolute -inset-4 rotate-3 rounded-[2.6rem] border border-cream/10"
      />
      <div
        aria-hidden
        className="absolute -inset-8 -rotate-2 rounded-[3rem] border border-cream/5"
      />

      <Link
        href={`/products/${product._id}`}
        prefetch={false}
        className="group relative block rounded-[2rem] bg-cream p-3 shadow-[0_40px_80px_-40px_rgb(0_0_0/0.6)] transition-transform duration-300 hover:-translate-y-1"
      >
        <div className="relative overflow-hidden rounded-[1.5rem] bg-sand">
          <ProductImage
            src={product.imageCover}
            alt={product.title}
            sizes="(min-width: 1024px) 40vw, 448px"
            priority
            className="aspect-square w-full"
            imageClassName="p-8 group-hover:scale-[1.03]"
          />
          <span className="absolute top-4 left-4 rounded-full bg-forest/90 px-3 py-1.5 text-[0.6rem] font-semibold tracking-[0.16em] text-cream uppercase backdrop-blur">
            Featured pick
          </span>
        </div>

        <div className="flex items-end justify-between gap-4 px-3 py-4">
          <div className="min-w-0">
            <p className="truncate text-[0.6rem] font-semibold tracking-[0.18em] text-terracotta uppercase">
              {product.brand?.name ?? "FreshCart"}
            </p>
            <h2 className="mt-1 line-clamp-2 font-heading text-xl leading-snug font-semibold text-forest">
              {product.title}
            </h2>
            <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1 font-semibold text-forest">
                <Star
                  aria-hidden
                  className="size-3.5 fill-terracotta text-terracotta"
                />
                {product.ratingsAverage.toFixed(1)}
              </span>
              <span aria-hidden>·</span>
              <span>{product.sold} sold</span>
            </div>
          </div>
          <p className="shrink-0 font-heading text-2xl font-semibold text-forest">
            {formatPrice(product.price)}
          </p>
        </div>
      </Link>

      <div className="absolute -left-4 bottom-28 hidden items-center gap-2.5 rounded-2xl border border-border/60 bg-white px-4 py-3 shadow-xl sm:flex">
        <span className="grid size-8 place-items-center rounded-full bg-secondary text-forest">
          <BadgeCheck aria-hidden className="size-4" />
        </span>
        <div>
          <p className="text-[0.6rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
            In the catalogue
          </p>
          <p className="text-xs font-semibold text-forest">Ready to explore</p>
        </div>
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <section className="relative overflow-hidden bg-forest text-cream">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-40 [background-image:radial-gradient(circle_at_1px_1px,rgb(247_243_232/0.08)_1px,transparent_0)] [background-size:22px_22px]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 -right-24 size-[34rem] rounded-full bg-[radial-gradient(circle_at_center,rgb(185_72_28/0.28),transparent_68%)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-40 -left-32 size-[30rem] rounded-full bg-[radial-gradient(circle_at_center,rgb(247_243_232/0.1),transparent_70%)]"
      />

      <div className="relative mx-auto grid max-w-7xl gap-14 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-10 lg:px-8 lg:py-24">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-cream/15 bg-cream/5 px-3.5 py-1.5 text-[0.65rem] font-semibold tracking-[0.2em] text-cream/75 uppercase">
            <Sparkles aria-hidden className="size-3.5 text-[#e8b27a]" />
            The FreshCart edit
          </p>

          <h1 className="mt-6 max-w-xl font-heading text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
            Everyday essentials,{" "}
            <span className="text-[#e8b27a] italic">thoughtfully</span> picked.
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-cream/70 sm:text-lg">
            Browse real products from the Route catalogue — from tech and
            fashion to beauty and home. Clear prices, honest details, and a
            storefront that gets out of your way.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button
              asChild
              variant="secondary"
              className="h-12 rounded-full px-6 text-sm font-semibold"
            >
              <Link href="/products" prefetch={false}>
                Shop all products
                <ArrowRight aria-hidden className="size-4" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="h-12 rounded-full border-cream/25 bg-transparent px-6 text-sm font-semibold text-cream hover:bg-cream/10 hover:text-cream"
            >
              <Link href="/categories" prefetch={false}>
                Browse categories
                <ArrowUpRight aria-hidden className="size-4" />
              </Link>
            </Button>
          </div>

          <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-2.5">
            {heroPoints.map((point) => (
              <li
                key={point}
                className="flex items-center gap-2 text-xs font-medium text-cream/60"
              >
                <span aria-hidden className="size-1.5 rounded-full bg-[#e8b27a]" />
                {point}
              </li>
            ))}
          </ul>
        </div>

        <Suspense fallback={<HeroShowcaseSkeleton />}>
          <HeroShowcase />
        </Suspense>
      </div>
    </section>
  );
}
