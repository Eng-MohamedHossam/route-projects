import Link from "next/link";
import { Suspense } from "react";

import { ErrorState } from "@/components/shared/error-state";
import { ProductGrid } from "@/components/shared/product-grid";
import { ProductGridSkeleton } from "@/components/shared/product-skeleton";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { getCatalog } from "@/lib/catalog/catalog";
import { queryCatalog } from "@/lib/catalog/query";
import { toSafeLog } from "@/lib/logging/safe-error";
import type { Product } from "@/types/api";

function FeaturedSkeleton() {
  return (
    <div aria-label="Loading new arrivals" role="status">
      <ProductGridSkeleton className="mt-8" count={8} />
      <span className="sr-only">Loading new arrivals…</span>
    </div>
  );
}

async function RecentProducts() {
  let products: Product[] = [];
  let failed = false;

  try {
    const catalog = await getCatalog();
    products = queryCatalog(catalog, { sort: "-createdAt", limit: 8 }).data;
  } catch (error) {
    console.error("[home] Recent products unavailable", toSafeLog(error));
    failed = true;
  }

  if (failed) {
    return (
      <ErrorState
        title="New arrivals are taking a moment"
        description="We couldn't reach the product catalogue just now. Please try again."
        action={
          <Button asChild variant="outline" className="h-10 px-5">
            <Link href="/?retry=arrivals" prefetch={false}>
              Try again
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    <ProductGrid
      className="mt-8"
      products={products}
      emptyTitle="The shelves are being restocked"
      emptyDescription="No products are published yet. Check back soon or browse the full catalogue."
    />
  );
}

export function FeaturedProductsSection() {
  return (
    <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 lg:px-8">
      <SectionHeading
        eyebrow="Just landed"
        title="Fresh arrivals"
        description="The latest additions to the catalogue, picked from the real product feed and ready to browse."
        action={{ label: "View all products", href: "/products" }}
      />
      <Suspense fallback={<FeaturedSkeleton />}>
        <RecentProducts />
      </Suspense>
    </section>
  );
}
