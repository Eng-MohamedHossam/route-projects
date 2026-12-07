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
  findBrand,
  parseCatalogQuery,
  queryCatalog,
  type CatalogSource,
} from "@/lib/catalog/query";
import { productCountsByCategory } from "@/lib/catalog/stats";
import { buildCatalogHref, toSearchParams } from "@/lib/catalog/url";
import { toSafeLog } from "@/lib/logging/safe-error";

export const dynamic = "force-dynamic";

interface BrandDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({
  params,
}: BrandDetailPageProps): Promise<Metadata> {
  const { id } = await params;

  let catalog: CatalogSource;
  try {
    catalog = await getCatalog();
  } catch {
    // The page renders its own catalogue error state; do not turn an upstream
    // outage into a false 404.
    return { title: "Brand" };
  }

  const brand = findBrand(catalog, id);
  if (!brand) notFound();

  const count = catalog.products.filter(
    (product) => product.brand?._id === brand._id,
  ).length;

  return {
    title: brand.name,
    description: `Browse ${count} ${count === 1 ? "product" : "products"} from ${brand.name} in the FreshCart catalogue.`,
  };
}

export default async function BrandDetailPage({
  params,
  searchParams,
}: BrandDetailPageProps) {
  const { id } = await params;
  const queryParams = toSearchParams(await searchParams);

  const catalog = await getCatalog().catch((error) => {
    console.error("[brand] Catalogue unavailable", toSafeLog(error));
    return null;
  });

  if (!catalog) {
    return (
      <main id="main-content">
        <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
          <CatalogBreadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Brands", href: "/brands" },
              { label: "Brand" },
            ]}
          />
        </div>
        <CatalogErrorState
          title="This brand is taking a moment"
          description="We couldn't reach the catalogue just now. Try again, or browse the brands already available."
          retryHref={`/brands/${encodeURIComponent(id)}`}
          className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8"
        />
      </main>
    );
  }

  const brand = findBrand(catalog, id);
  if (!brand) notFound();

  const brandProducts = catalog.products.filter(
    (product) => product.brand?._id === brand._id,
  );

  const query = parseCatalogQuery(queryParams);
  let result = queryCatalog(catalog, {
    brand: brand._id,
    sort: query.sort ?? "-createdAt",
    page: query.page,
    limit: 12,
  });
  const requestedPage = Math.max(1, Math.trunc(query.page ?? 1));

  if (result.results > 0 && requestedPage > result.metadata.numberOfPages) {
    result = queryCatalog(catalog, {
      brand: brand._id,
      sort: query.sort ?? "-createdAt",
      page: result.metadata.numberOfPages,
      limit: 12,
    });
  }

  const categoryCounts = productCountsByCategory(brandProducts);
  const categories = catalog.categories
    .map((category) => ({
      category,
      count: categoryCounts.get(category._id) ?? 0,
    }))
    .filter((entry) => entry.count > 0)
    .sort(
      (a, b) =>
        b.count - a.count ||
        a.category.name.localeCompare(b.category.name),
    );

  const catalogueHref = buildCatalogHref("/products", new URLSearchParams(), {
    brand: brand._id,
  });

  return (
    <main id="main-content">
      <CatalogPageHeader
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Brands", href: "/brands" },
          { label: brand.name },
        ]}
        eyebrow="Brand"
        title={brand.name}
        description={`${brandProducts.length} ${
          brandProducts.length === 1 ? "product" : "products"
        } from this brand in the live catalogue.`}
        media={
          <ProductImage
            src={brand.image}
            alt={brand.name}
            sizes="128px"
            fit="contain"
            className="size-28 rounded-3xl bg-white sm:size-32"
            imageClassName="p-4"
          />
        }
      >
        <Button asChild className="h-10 rounded-full px-5">
          <Link href={catalogueHref} prefetch={false}>
            Shop with filters
          </Link>
        </Button>
      </CatalogPageHeader>

      {categories.length > 0 ? (
        <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
          <p className="text-[0.68rem] font-semibold tracking-[0.2em] text-forest uppercase">
            Shop by category
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {categories.map(({ category, count }) => (
              <Link
                key={category._id}
                href={buildCatalogHref("/products", new URLSearchParams(), {
                  brand: brand._id,
                  category: category._id,
                })}
                prefetch={false}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-medium text-forest transition-colors hover:border-terracotta/40 hover:text-terracotta"
              >
                {category.name}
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
              Products from {brand.name}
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
              title="No products from this brand yet"
              description="The catalogue has not published products from this brand. Browse the rest of the store in the meantime."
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
          pathname={`/brands/${brand._id}`}
          params={queryParams}
          currentPage={result.metadata.currentPage}
          numberOfPages={result.metadata.numberOfPages}
        />
      </div>
    </main>
  );
}
