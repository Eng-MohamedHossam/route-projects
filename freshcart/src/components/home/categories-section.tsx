import Link from "next/link";
import { Suspense } from "react";
import { LayoutGrid } from "lucide-react";

import { CategoryCard, CategoryCardSkeleton } from "@/components/shared/category-card";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { SectionHeading } from "@/components/shared/section-heading";
import { Button } from "@/components/ui/button";
import { getCatalog } from "@/lib/catalog/catalog";
import { toSafeLog } from "@/lib/logging/safe-error";
import { cn } from "@/lib/utils";
import type { Category } from "@/types/api";

function CategorySectionSkeleton() {
  return (
    <div
      className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3 lg:grid-cols-3"
      aria-label="Loading categories"
      role="status"
    >
      {Array.from({ length: 3 }, (_, index) => (
        <CategoryCardSkeleton key={index} />
      ))}
      <span className="sr-only">Loading categories…</span>
    </div>
  );
}

async function CategoriesGrid() {
  let categories: Array<{ category: Category; count: number }> = [];
  let failed = false;

  try {
    const catalog = await getCatalog();

    const counts = new Map<string, number>();
    for (const product of catalog.products) {
      const id = product.category?._id;
      if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
    }

    categories = [...catalog.categories]
      .map((category) => ({
        category,
        count: counts.get(category._id) ?? 0,
      }))
      .sort(
        (a, b) =>
          b.count - a.count ||
          a.category.name.localeCompare(b.category.name),
      )
      .filter((entry) => entry.count > 0)
      .slice(0, 6);
  } catch (error) {
    console.error("[home] Categories unavailable", toSafeLog(error));
    failed = true;
  }

  if (failed) {
    return (
      <ErrorState
        title="Categories are taking a moment"
        description="We couldn't reach the catalogue just now. Refresh the page or browse all products instead."
        action={
          <Button asChild variant="outline" className="h-10 px-5">
            <Link href="/products" prefetch={false}>
              Browse all products
            </Link>
          </Button>
        }
      />
    );
  }

  if (categories.length === 0) {
    return (
      <EmptyState
        icon={LayoutGrid}
        title="Categories are on their way"
        description="The catalogue has not published any categories yet. Check back shortly."
        action={
          <Button asChild variant="outline" className="h-10 px-5">
            <Link href="/categories" prefetch={false}>
              Open categories
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    <div
      className={cn(
        "mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3",
        categories.length > 3 ? "lg:grid-cols-6" : "lg:grid-cols-3",
      )}
    >
      {categories.map(({ category, count }) => (
        <CategoryCard key={category._id} category={category} count={count} />
      ))}
    </div>
  );
}

export function CategoriesSection() {
  return (
    <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6 lg:px-8">
      <SectionHeading
        eyebrow="Shop by category"
        title="Find your corner of the store"
        description="From everyday tech to wardrobe staples, explore the catalogue by the categories that matter to you."
        action={{ label: "All categories", href: "/categories" }}
      />
      <Suspense fallback={<CategorySectionSkeleton />}>
        <CategoriesGrid />
      </Suspense>
    </section>
  );
}
