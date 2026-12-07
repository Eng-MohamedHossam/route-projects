import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { ProductImage } from "@/components/shared/product-image";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { Brand } from "@/types/api";

interface BrandCardProps {
  brand: Brand;
  count?: number;
  className?: string;
}

export function BrandCard({ brand, count, className }: BrandCardProps) {
  return (
    <Link
      href={`/brands/${brand._id}`}
      prefetch={false}
      className={cn(
        "group flex flex-col overflow-hidden rounded-3xl border border-border/80 bg-card shadow-[0_18px_40px_-34px_rgb(18_33_27/0.5)] transition duration-300 hover:-translate-y-1 hover:border-terracotta/30 hover:shadow-[0_24px_50px_-30px_rgb(18_33_27/0.4)]",
        className,
      )}
    >
      <ProductImage
        src={brand.image}
        alt={brand.name}
        sizes="(min-width: 1280px) 18vw, (min-width: 1024px) 22vw, (min-width: 640px) 30vw, 46vw"
        fit="contain"
        className="aspect-[3/2] w-full bg-white"
        imageClassName="p-6 group-hover:scale-[1.05]"
      />
      <div className="flex items-center justify-between gap-3 px-4 pb-4 pt-1">
        <div className="min-w-0">
          <h3 className="line-clamp-1 font-heading text-base font-semibold text-forest">
            {brand.name}
          </h3>
          {typeof count === "number" ? (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {count} {count === 1 ? "product" : "products"}
            </p>
          ) : null}
        </div>
        <span className="grid size-8 shrink-0 place-items-center rounded-full border border-border bg-background text-forest transition-colors group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground">
          <ArrowUpRight aria-hidden className="size-4" />
        </span>
      </div>
    </Link>
  );
}

export function BrandCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-3xl border border-border/80 bg-card",
        className,
      )}
      aria-hidden
    >
      <Skeleton className="aspect-[3/2] w-full rounded-none" />
      <div className="flex items-center justify-between gap-3 px-4 pb-4 pt-2">
        <div className="w-full">
          <Skeleton className="h-4 w-2/3 rounded-full" />
          <Skeleton className="mt-2 h-2.5 w-16 rounded-full" />
        </div>
        <Skeleton className="size-8 shrink-0 rounded-full" />
      </div>
    </div>
  );
}
