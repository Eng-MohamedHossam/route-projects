import type { Metadata } from "next";
import Link from "next/link";
import { SearchX } from "lucide-react";

import { ActiveFilters } from "@/components/catalog/active-filters";
import { CatalogErrorState } from "@/components/catalog/catalog-error-state";
import { CatalogFilterSheet } from "@/components/catalog/catalog-filter-sheet";
import { CatalogFilters } from "@/components/catalog/catalog-filters";
import { CatalogPageHeader } from "@/components/catalog/catalog-page-header";
import { CatalogSort } from "@/components/catalog/catalog-sort";
import { Pagination } from "@/components/catalog/pagination";
import { EmptyState } from "@/components/shared/empty-state";
import { ProductGrid } from "@/components/shared/product-grid";
import { Button } from "@/components/ui/button";
import { getCatalog } from "@/lib/catalog/catalog";
import { parseCatalogQuery, queryCatalog } from "@/lib/catalog/query";
import {
  productCountsByBrand,
  productCountsByCategory,
} from "@/lib/catalog/stats";
import {
  activeFilterCount,
  resultRange,
  toSearchParams,
} from "@/lib/catalog/url";
import { toSafeLog } from "@/lib/logging/safe-error";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Products",
  description:
    "Browse every product in the FreshCart catalogue. Search, filter by category, brand, price and rating, and sort the real Route product feed.",
};

interface ProductsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ProductsPage({
  searchParams,
}: ProductsPageProps) {
  const params = toSearchParams(await searchParams);

  const catalog = await getCatalog().catch((error) => {
    console.error("[products] Catalogue unavailable", toSafeLog(error));
    return null;
  });

  if (!catalog) {
    return (
      <main id="main-content">
        <CatalogPageHeader
          breadcrumbs={[
            { label: "Home", href: "/" },
            { label: "Products" },
          ]}
          eyebrow="Shop the catalogue"
          title="All products"
          description="Browse the full FreshCart catalogue."
        />
        <CatalogErrorState
          title="The catalogue is taking a moment"
          description="We couldn't reach the store service just now. Try again, or explore the categories already loaded elsewhere."
          retryHref="/products"
          className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8"
        />
      </main>
    );
  }

  const query = parseCatalogQuery(params);
  let result = queryCatalog(catalog, query);
  const requestedPage = Math.max(1, Math.trunc(query.page ?? 1));

  // Clamp out-of-range pages to the last page instead of rendering an empty
  // grid. The URL keeps the requested page, but the content is always valid.
  if (result.results > 0 && requestedPage > result.metadata.numberOfPages) {
    result = queryCatalog(catalog, {
      ...query,
      page: result.metadata.numberOfPages,
    });
  }

  const categoryCounts = productCountsByCategory(catalog.products);
  const brandCounts = productCountsByBrand(catalog.products);

  const currentKeyword = params.get("keyword") ?? "";
  const currentCategory = params.get("category") ?? "";
  const currentBrand = params.get("brand") ?? "";
  const currentMinPrice = params.get("minPrice") ?? "";
  const currentMaxPrice = params.get("maxPrice") ?? "";
  const currentMinRating = params.get("minRating") ?? "";

  const categoryOptions = catalog.categories
    .map((category) => ({
      _id: category._id,
      name: category.name,
      slug: category.slug,
      count: categoryCounts.get(category._id) ?? 0,
    }))
    .filter(
      (category) =>
        category.count > 0 ||
        category._id === currentCategory ||
        category.slug === currentCategory,
    )
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const brandOptions = catalog.brands
    .map((brand) => ({
      _id: brand._id,
      name: brand.name,
      slug: brand.slug,
      count: brandCounts.get(brand._id) ?? 0,
    }))
    .filter(
      (brand) =>
        brand.count > 0 ||
        brand._id === currentBrand ||
        brand.slug === currentBrand,
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  const categoryName = categoryOptions.find(
    (category) =>
      category._id === currentCategory || category.slug === currentCategory,
  )?.name;
  const brandName = brandOptions.find(
    (brand) => brand._id === currentBrand || brand.slug === currentBrand,
  )?.name;

  const heading = currentKeyword
    ? `Search results for “${currentKeyword}”`
    : categoryName || brandName || "All products";

  const description = currentKeyword
    ? "Real catalogue matches, filtered and sorted on the server."
    : categoryName
      ? `Products in ${categoryName}, ready to filter and sort.`
      : brandName
        ? `Products from ${brandName}, ready to filter and sort.`
        : "Browse the full catalogue. Use the filters to narrow by category, brand, price, and rating.";

  const range = resultRange(
    result.metadata.currentPage,
    result.metadata.limit,
    result.results,
  );
  const filterCount = activeFilterCount(params);
  const sortValue = query.sort ?? "-createdAt";
  const paramsKey = params.toString() || "all";
  const filterValues = {
    keyword: currentKeyword,
    category: currentCategory,
    brand: currentBrand,
    minPrice: currentMinPrice,
    maxPrice: currentMaxPrice,
    minRating: currentMinRating,
  };

  const emptyTitle = currentKeyword
    ? `No products match “${currentKeyword}”`
    : "No products match these filters";
  const emptyDescription = currentKeyword
    ? "Try a different spelling, a shorter search term, or remove one of the filters."
    : "Try widening the price range or clearing one of the active filters.";

  return (
    <main id="main-content">
      <CatalogPageHeader
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Products" },
        ]}
        eyebrow="Shop the catalogue"
        title={heading}
        description={description}
      >
        <p className="inline-flex items-center rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-forest">
          {result.results} {result.results === 1 ? "product" : "products"}
        </p>
      </CatalogPageHeader>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <div className="lg:grid lg:grid-cols-[17rem_1fr] lg:gap-10 xl:grid-cols-[18rem_1fr]">
          <aside className="hidden lg:block">
            <div className="sticky top-32 rounded-3xl border border-border/80 bg-card p-5">
              <CatalogFilters
                key={paramsKey}
                pathname="/products"
                baseParams={params.toString()}
                categories={categoryOptions}
                brands={brandOptions}
                current={filterValues}
              />
            </div>
          </aside>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <CatalogFilterSheet
                  activeCount={filterCount}
                  pathname="/products"
                  baseParams={params.toString()}
                  categories={categoryOptions}
                  brands={brandOptions}
                  current={filterValues}
                />
                <p className="text-sm text-muted-foreground">
                  {result.results === 0
                    ? "No products"
                    : `${range.start}–${range.end} of ${result.results} products`}
                </p>
              </div>

              <CatalogSort
                pathname="/products"
                baseParams={params.toString()}
                value={sortValue}
              />
            </div>

            <div className="mt-4">
              <ActiveFilters
                pathname="/products"
                params={params}
                categories={catalog.categories}
                brands={catalog.brands}
                subcategories={catalog.subcategories}
              />
            </div>

            <div className="mt-6">
              {result.data.length > 0 ? (
                <ProductGrid products={result.data} priorityCount={4} />
              ) : (
                <EmptyState
                  icon={SearchX}
                  title={emptyTitle}
                  description={emptyDescription}
                  action={
                    <Button asChild variant="outline" className="h-10 px-5">
                      <Link href="/products" prefetch={false}>
                        Clear filters
                      </Link>
                    </Button>
                  }
                />
              )}
            </div>

            <Pagination
              pathname="/products"
              params={params}
              currentPage={result.metadata.currentPage}
              numberOfPages={result.metadata.numberOfPages}
            />
          </div>
        </div>
      </div>
    </main>
  );
}
