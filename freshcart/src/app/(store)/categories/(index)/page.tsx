import type { Metadata } from "next";
import Link from "next/link";
import { LayoutGrid } from "lucide-react";

import { CatalogErrorState } from "@/components/catalog/catalog-error-state";
import { CatalogPageHeader } from "@/components/catalog/catalog-page-header";
import { CategoryCard } from "@/components/shared/category-card";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { getCatalog } from "@/lib/catalog/catalog";
import { productCountsByCategory } from "@/lib/catalog/stats";
import { toSafeLog } from "@/lib/logging/safe-error";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Categories",
  description:
    "Browse every category in the FreshCart catalogue, with live product counts from the real Route product feed.",
};

export default async function CategoriesPage() {
  const catalog = await getCatalog().catch((error) => {
    console.error("[categories] Catalogue unavailable", toSafeLog(error));
    return null;
  });

  if (!catalog) {
    return (
      <main id="main-content">
        <CatalogPageHeader
          breadcrumbs={[
            { label: "Home", href: "/" },
            { label: "Categories" },
          ]}
          eyebrow="Browse the catalogue"
          title="Shop by category"
          description="Find your corner of the store."
        />
        <CatalogErrorState
          title="Categories are taking a moment"
          description="We couldn't reach the store service just now. Try again, or browse all products instead."
          retryHref="/categories"
          className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8"
        />
      </main>
    );
  }

  const counts = productCountsByCategory(catalog.products);
  const categories = catalog.categories
    .map((category) => ({
      category,
      count: counts.get(category._id) ?? 0,
    }))
    .sort(
      (a, b) =>
        b.count - a.count ||
        a.category.name.localeCompare(b.category.name),
    );

  return (
    <main id="main-content">
      <CatalogPageHeader
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Categories" },
        ]}
        eyebrow="Browse the catalogue"
        title="Shop by category"
        description="Every category in the real catalogue, with live product counts. Open a category to see its products and subcategories."
      >
        <p className="inline-flex items-center rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-forest">
          {categories.length}{" "}
          {categories.length === 1 ? "category" : "categories"}
        </p>
      </CatalogPageHeader>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        {categories.length === 0 ? (
          <EmptyState
            icon={LayoutGrid}
            title="Categories are on their way"
            description="The catalogue has not published any categories yet. Check back shortly."
            action={
              <Button asChild variant="outline" className="h-10 px-5">
                <Link href="/products" prefetch={false}>
                  Browse all products
                </Link>
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {categories.map(({ category, count }) => (
              <CategoryCard
                key={category._id}
                category={category}
                count={count}
              />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
