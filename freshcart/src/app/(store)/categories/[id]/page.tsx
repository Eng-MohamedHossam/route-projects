import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PackageOpen } from "lucide-react";

import { CatalogBreadcrumbs } from "@/components/catalog/catalog-breadcrumbs";
import { CatalogErrorState } from "@/components/catalog/catalog-error-state";
import { CatalogPageHeader } from "@/components/catalog/catalog-page-header";
import { Pagination } from "@/components/catalog/pagination";
import { EmptyState } from "@/components/shared/empty-state";
import { ProductGrid } from "@/components/shared/product-grid";
import { ProductImage } from "@/components/shared/product-image";
import { Button } from "@/components/ui/button";
import { getCatalog } from "@/lib/catalog/catalog";
import {
  findCategory,
  parseCatalogQuery,
  queryCatalog,
  type CatalogSource,
} from "@/lib/catalog/query";
import {
  categoryIdOf,
  productCountsBySubcategory,
} from "@/lib/catalog/stats";
import { buildCatalogHref, toSearchParams } from "@/lib/catalog/url";
import { toSafeLog } from "@/lib/logging/safe-error";

export const dynamic = "force-dynamic";

interface CategoryDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({
  params,
}: CategoryDetailPageProps): Promise<Metadata> {
  const { id } = await params;

  let catalog: CatalogSource;
  try {
    catalog = await getCatalog();
  } catch {
    // The page renders its own catalogue error state; do not turn an upstream
    // outage into a false 404.
    return { title: "Category" };
  }

  const category = findCategory(catalog, id);
  if (!category) notFound();

  const count = catalog.products.filter(
    (product) => product.category?._id === category._id,
  ).length;

  return {
    title: category.name,
    description: `Browse ${count} ${count === 1 ? "product" : "products"} in ${category.name} from the FreshCart catalogue.`,
  };
}

export default async function CategoryDetailPage({
  params,
  searchParams,
}: CategoryDetailPageProps) {
  const { id } = await params;
  const queryParams = toSearchParams(await searchParams);

  const catalog = await getCatalog().catch((error) => {
    console.error("[category] Catalogue unavailable", toSafeLog(error));
    return null;
  });

  if (!catalog) {
    return (
      <main id="main-content">
        <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
          <CatalogBreadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Categories", href: "/categories" },
              { label: "Category" },
            ]}
          />
        </div>
        <CatalogErrorState
          title="This category is taking a moment"
          description="We couldn't reach the catalogue just now. Try again, or browse the categories already available."
          retryHref={`/categories/${encodeURIComponent(id)}`}
          className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8"
        />
      </main>
    );
  }

  const category = findCategory(catalog, id);
  if (!category) notFound();

  const categoryProducts = catalog.products.filter(
    (product) => product.category?._id === category._id,
  );

  const query = parseCatalogQuery(queryParams);
  let result = queryCatalog(catalog, {
    category: category._id,
    sort: query.sort ?? "-createdAt",
    page: query.page,
    limit: 12,
  });
  const requestedPage = Math.max(1, Math.trunc(query.page ?? 1));

  if (result.results > 0 && requestedPage > result.metadata.numberOfPages) {
    result = queryCatalog(catalog, {
      category: category._id,
      sort: query.sort ?? "-createdAt",
      page: result.metadata.numberOfPages,
      limit: 12,
    });
  }

  const subcategoryCounts = productCountsBySubcategory(categoryProducts);
  const subcategories = catalog.subcategories
    .filter((subcategory) => categoryIdOf(subcategory) === category._id)
    .map((subcategory) => ({
      subcategory,
      count: subcategoryCounts.get(subcategory._id) ?? 0,
    }))
    .sort(
      (a, b) =>
        b.count - a.count ||
        a.subcategory.name.localeCompare(b.subcategory.name),
    );

  const catalogueHref = buildCatalogHref("/products", new URLSearchParams(), {
    category: category._id,
  });

  return (
    <main id="main-content">
      <CatalogPageHeader
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Categories", href: "/categories" },
          { label: category.name },
        ]}
        eyebrow="Category"
        title={category.name}
        description={`${categoryProducts.length} ${
          categoryProducts.length === 1 ? "product" : "products"
        } in this category from the live catalogue.`}
        media={
          <ProductImage
            src={category.image}
            alt={category.name}
            sizes="128px"
            fit="cover"
            className="size-28 rounded-3xl sm:size-32"
          />
        }
      >
        <Button asChild className="h-10 rounded-full px-5">
          <Link href={catalogueHref} prefetch={false}>
            Shop with filters
          </Link>
        </Button>
      </CatalogPageHeader>

      {subcategories.length > 0 ? (
        <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
          <p className="text-[0.68rem] font-semibold tracking-[0.2em] text-forest uppercase">
            Subcategories
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {subcategories.map(({ subcategory, count }) => (
              <Link
                key={subcategory._id}
                href={buildCatalogHref(
                  "/products",
                  new URLSearchParams(),
                  {
                    category: category._id,
                    subcategory: subcategory._id,
                  },
                )}
                prefetch={false}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-medium text-forest transition-colors hover:border-terracotta/40 hover:text-terracotta"
              >
                {subcategory.name}
                <span className="rounded-full bg-muted px-2 py-0.5 text-[0.65rem] font-semibold text-muted-foreground">
                  {count}
                </span>
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-forest">
              Products in {category.name}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {result.results}{" "}
              {result.results === 1 ? "product" : "products"}
            </p>
          </div>
          <Button asChild variant="outline" className="h-10 rounded-full px-4">
            <Link href={catalogueHref} prefetch={false}>
              View in catalogue
            </Link>
          </Button>
        </div>

        <div className="mt-6">
          {result.data.length > 0 ? (
            <ProductGrid products={result.data} priorityCount={4} />
          ) : (
            <EmptyState
              icon={PackageOpen}
              title="No products in this category yet"
              description="The catalogue has not published products in this category. Browse the rest of the store in the meantime."
              action={
                <Button asChild variant="outline" className="h-10 px-5">
                  <Link href="/products" prefetch={false}>
                    Browse all products
                  </Link>
                </Button>
              }
            />
          )}
        </div>

        <Pagination
          pathname={`/categories/${category._id}`}
          params={queryParams}
          currentPage={result.metadata.currentPage}
          numberOfPages={result.metadata.numberOfPages}
        />
      </div>
    </main>
  );
}
