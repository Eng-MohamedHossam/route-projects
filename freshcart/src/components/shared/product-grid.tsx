import Link from "next/link";
import type { ReactNode } from "react";
import { PackageOpen } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ProductCard } from "@/components/shared/product-card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Product } from "@/types/api";

interface ProductGridProps {
  products: Product[];
  priorityCount?: number;
  className?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
}

export function ProductGrid({
  products,
  priorityCount = 0,
  className,
  emptyTitle = "No products to show yet",
  emptyDescription = "New arrivals will appear here as soon as the catalogue is updated.",
  emptyAction,
}: ProductGridProps) {
  if (products.length === 0) {
    return (
      <EmptyState
        icon={PackageOpen}
        title={emptyTitle}
        description={emptyDescription}
        action={
          emptyAction ?? (
            <Button asChild variant="outline" className="h-10 px-5">
              <Link href="/products" prefetch={false}>
                Browse the catalogue
              </Link>
            </Button>
          )
        }
      />
    );
  }

  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4",
        className,
      )}
    >
      {products.map((product, index) => (
        <ProductCard
          key={product._id}
          product={product}
          priority={index < priorityCount}
        />
      ))}
    </div>
  );
}
