import Link from "next/link";
import { Star } from "lucide-react";

import { ProductCardActions } from "@/components/cart/product-card-actions";
import { ProductImage } from "@/components/shared/product-image";
import { formatCompact, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Product } from "@/types/api";

interface ProductCardProps {
  product: Product;
  priority?: boolean;
  className?: string;
}

export function ProductCard({
  product,
  priority = false,
  className,
}: ProductCardProps) {
  const soldOut = product.quantity <= 0;
  const lowStock = !soldOut && product.quantity <= 5;
  const hasReviews = product.ratingsQuantity > 0;

  return (
    <article className={cn("group flex flex-col", className)}>
      <div className="relative overflow-hidden rounded-3xl border border-border/70 bg-sand/70">
        <Link
          href={`/products/${product._id}`}
          prefetch={false}
          tabIndex={-1}
          aria-hidden
          className="block outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          <ProductImage
            src={product.imageCover}
            alt={product.title}
            sizes="(min-width: 1024px) 23vw, (min-width: 640px) 30vw, 46vw"
            priority={priority}
            className="aspect-[4/5] w-full"
            imageClassName="p-5 object-contain group-hover:scale-[1.04]"
          />
        </Link>

        <div className="pointer-events-none absolute top-3 left-3 max-w-[62%]">
          <span className="inline-block max-w-full truncate rounded-full bg-background/90 px-2.5 py-1 text-[0.6rem] font-semibold tracking-[0.14em] text-forest uppercase shadow-sm backdrop-blur">
            {product.category?.name ?? "FreshCart"}
          </span>
        </div>

        {soldOut ? (
          <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-forest px-2.5 py-1 text-[0.6rem] font-semibold tracking-[0.14em] text-cream uppercase">
            Sold out
          </span>
        ) : lowStock ? (
          <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-terracotta px-2.5 py-1 text-[0.6rem] font-semibold tracking-[0.14em] text-terracotta-foreground uppercase">
            Low stock
          </span>
        ) : null}

        <ProductCardActions product={product} />
      </div>

      <div className="flex flex-1 flex-col px-1 pt-4">
        <p className="truncate text-[0.65rem] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
          {product.brand?.name ?? "FreshCart"}
        </p>
        <Link
          href={`/products/${product._id}`}
          prefetch={false}
          className="rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
        >
          <h3 className="mt-1.5 line-clamp-2 font-heading text-base leading-snug font-semibold text-forest transition-colors group-hover:text-terracotta sm:text-lg">
            {product.title}
          </h3>
        </Link>

        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1 font-semibold text-forest">
            <Star
              aria-hidden
              className="size-3.5 fill-terracotta text-terracotta"
            />
            {product.ratingsAverage.toFixed(1)}
          </span>
          <span aria-hidden className="text-border">
            ·
          </span>
          <span>
            {hasReviews
              ? `${formatCompact(product.ratingsQuantity)} reviews`
              : "No reviews yet"}
          </span>
        </div>

        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <p className="font-heading text-lg font-semibold text-forest sm:text-xl">
            {formatPrice(product.price)}
          </p>
          <span className="inline-flex items-center gap-1.5 pb-0.5 text-[0.65rem] font-medium text-muted-foreground">
            <span
              aria-hidden
              className={cn(
                "size-1.5 rounded-full",
                soldOut ? "bg-terracotta" : "bg-emerald-600",
              )}
            />
            {soldOut ? "Unavailable" : "In stock"}
          </span>
        </div>
      </div>
    </article>
  );
}
