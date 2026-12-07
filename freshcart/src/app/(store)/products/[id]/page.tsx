import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CatalogBreadcrumbs } from "@/components/catalog/catalog-breadcrumbs";
import { CatalogErrorState } from "@/components/catalog/catalog-error-state";
import { ProductGallery } from "@/components/catalog/product-gallery";
import { ProductPurchaseActions } from "@/components/catalog/product-purchase-actions";
import { ProductReviewsSection } from "@/components/catalog/product-reviews-section";
import { ProductReviewsSkeleton } from "@/components/catalog/product-reviews-skeleton";
import { ProductGrid } from "@/components/shared/product-grid";
import { RatingStars } from "@/components/shared/rating-stars";
import { SectionHeading } from "@/components/shared/section-heading";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { getCatalog } from "@/lib/catalog/catalog";
import { findProduct, queryCatalog, type CatalogSource } from "@/lib/catalog/query";
import { buildCatalogHref } from "@/lib/catalog/url";
import { formatCompact, formatPrice } from "@/lib/format";
import { toSafeLog } from "@/lib/logging/safe-error";
import type { Product } from "@/types/api";

export const dynamic = "force-dynamic";

interface ProductDetailPageProps {
  params: Promise<{ id: string }>;
}

const dateFormatter = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

function formatDate(value: string | undefined) {
  if (!value) return "Unknown";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Unknown"
    : dateFormatter.format(date);
}

function trimDescription(value: string, length = 160) {
  if (value.length <= length) return value;
  return `${value.slice(0, length - 1).trimEnd()}…`;
}

export async function generateMetadata({
  params,
}: ProductDetailPageProps): Promise<Metadata> {
  const { id } = await params;

  let catalog: CatalogSource;
  try {
    catalog = await getCatalog();
  } catch {
    // The page renders its own catalogue error state; do not turn an upstream
    // outage into a false 404.
    return { title: "Product" };
  }

  const product = findProduct(catalog, id);
  if (!product) notFound();

  return {
    title: product.title,
    description: trimDescription(product.description),
  };
}

export default async function ProductDetailPage({
  params,
}: ProductDetailPageProps) {
  const { id } = await params;

  const catalog = await getCatalog().catch((error) => {
    console.error("[product] Catalogue unavailable", toSafeLog(error));
    return null;
  });

  if (!catalog) {
    return (
      <main id="main-content">
        <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
          <CatalogBreadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Products", href: "/products" },
              { label: "Product" },
            ]}
          />
        </div>
        <CatalogErrorState
          title="This product is taking a moment"
          description="We couldn't reach the catalogue just now. Try again, or browse the products that are already available."
          retryHref={`/products/${encodeURIComponent(id)}`}
          className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8"
        />
      </main>
    );
  }

  const product = findProduct(catalog, id);
  if (!product) notFound();

  const galleryImages = [product.imageCover, ...(product.images ?? [])].filter(
    Boolean,
  );
  const subcategories = product.subcategory ?? [];
  const soldOut = product.quantity <= 0;
  const lowStock = !soldOut && product.quantity <= 5;
  const stockLabel = soldOut
    ? "Sold out"
    : lowStock
      ? "Low stock"
      : "In stock";

  const related: Product[] = [];
  const seen = new Set<string>([product._id]);

  function addRelated(items: Product[]) {
    for (const item of items) {
      if (related.length >= 4) break;
      if (seen.has(item._id)) continue;
      seen.add(item._id);
      related.push(item);
    }
  }

  if (product.category?._id) {
    addRelated(
      queryCatalog(catalog, {
        category: product.category._id,
        sort: "-ratingsAverage",
        limit: 12,
      }).data,
    );
  }

  if (related.length < 4 && product.brand?._id) {
    addRelated(
      queryCatalog(catalog, {
        brand: product.brand._id,
        sort: "-ratingsAverage",
        limit: 12,
      }).data,
    );
  }

  return (
    <main id="main-content">
      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
        <CatalogBreadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "Products", href: "/products" },
            { label: product.title },
          ]}
        />
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <div className="grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
          <ProductGallery
            key={product._id}
            images={galleryImages}
            title={product.title}
          />

          <div>
            <div className="flex flex-wrap items-center gap-2 text-[0.68rem] font-semibold tracking-[0.16em] uppercase">
              {product.brand?._id ? (
                <Link
                  href={`/brands/${product.brand._id}`}
                  prefetch={false}
                  className="text-terracotta hover:underline"
                >
                  {product.brand.name}
                </Link>
              ) : (
                <span className="text-terracotta">FreshCart</span>
              )}
              <span aria-hidden className="text-border">
                /
              </span>
              {product.category?._id ? (
                <Link
                  href={`/categories/${product.category._id}`}
                  prefetch={false}
                  className="text-muted-foreground hover:text-forest"
                >
                  {product.category.name}
                </Link>
              ) : (
                <span className="text-muted-foreground">Catalogue</span>
              )}
            </div>

            <h1 className="mt-3 font-heading text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
              {product.title}
            </h1>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <span className="inline-flex items-center gap-2">
                <RatingStars rating={product.ratingsAverage} />
                <span className="font-semibold text-forest">
                  {product.ratingsAverage.toFixed(1)}
                </span>
              </span>
              <a
                href="#reviews"
                className="text-muted-foreground underline-offset-4 hover:text-terracotta hover:underline"
              >
                {formatCompact(product.ratingsQuantity)} reviews
              </a>
              <span className="text-muted-foreground">
                {formatCompact(product.sold)} sold
              </span>
            </div>

            <p className="mt-6 font-heading text-3xl font-semibold text-forest sm:text-4xl">
              {formatPrice(product.price)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Price in Egyptian pounds.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Badge
                variant={
                  soldOut
                    ? "destructive"
                    : lowStock
                      ? "secondary"
                      : "outline"
                }
                className="rounded-full px-3 py-1 text-[0.65rem] font-semibold tracking-[0.12em] uppercase"
              >
                {stockLabel}
              </Badge>
              <span className="text-sm text-muted-foreground">
                {soldOut
                  ? "Currently unavailable"
                  : `${formatCompact(product.quantity)} available`}
              </span>
            </div>

            <p className="mt-6 text-sm leading-relaxed text-muted-foreground sm:text-base">
              {product.description}
            </p>

            <ProductPurchaseActions
              productId={product._id}
              title={product.title}
              quantity={product.quantity}
            />

            <Separator className="my-8" />

            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-[0.65rem] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                  Brand
                </dt>
                <dd className="mt-1 font-medium text-forest">
                  {product.brand?._id ? (
                    <Link
                      href={`/brands/${product.brand._id}`}
                      prefetch={false}
                      className="hover:text-terracotta"
                    >
                      {product.brand.name}
                    </Link>
                  ) : (
                    "FreshCart"
                  )}
                </dd>
              </div>

              <div>
                <dt className="text-[0.65rem] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                  Category
                </dt>
                <dd className="mt-1 font-medium text-forest">
                  {product.category?._id ? (
                    <Link
                      href={`/categories/${product.category._id}`}
                      prefetch={false}
                      className="hover:text-terracotta"
                    >
                      {product.category.name}
                    </Link>
                  ) : (
                    "Catalogue"
                  )}
                </dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="text-[0.65rem] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                  Subcategories
                </dt>
                <dd className="mt-2 flex flex-wrap gap-2">
                  {subcategories.length > 0 ? (
                    subcategories.map((subcategory) => (
                      <Link
                        key={subcategory._id}
                        href={buildCatalogHref(
                          "/products",
                          new URLSearchParams(),
                          {
                            category: product.category?._id,
                            subcategory: subcategory._id,
                          },
                        )}
                        prefetch={false}
                        className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-forest transition-colors hover:border-terracotta/40 hover:text-terracotta"
                      >
                        {subcategory.name}
                      </Link>
                    ))
                  ) : (
                    <span className="text-muted-foreground">
                      Not specified
                    </span>
                  )}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <section className="mt-16 grid gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-border/80 bg-card p-6 sm:p-8">
            <h2 className="font-heading text-2xl font-semibold text-forest">
              Product description
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
              {product.description}
            </p>
          </div>

          <div className="rounded-3xl border border-border/80 bg-card p-6 sm:p-8">
            <h2 className="font-heading text-2xl font-semibold text-forest">
              Product details
            </h2>
            <dl className="mt-4 divide-y divide-border/70 text-sm">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Rating</dt>
                <dd className="font-medium text-forest">
                  {product.ratingsAverage.toFixed(1)} / 5
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Reviews</dt>
                <dd className="font-medium text-forest">
                  {formatCompact(product.ratingsQuantity)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Sold</dt>
                <dd className="font-medium text-forest">
                  {formatCompact(product.sold)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Availability</dt>
                <dd className="font-medium text-forest">{stockLabel}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Last updated</dt>
                <dd className="font-medium text-forest">
                  {formatDate(product.updatedAt)}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        <Suspense fallback={<ProductReviewsSkeleton />}>
          <ProductReviewsSection
            productId={product._id}
            average={product.ratingsAverage}
            ratingsQuantity={product.ratingsQuantity}
          />
        </Suspense>

        {related.length > 0 ? (
          <section className="mt-16">
            <SectionHeading
              eyebrow="Keep browsing"
              title="You may also like"
              description="More real products from the same catalogue."
              action={{ label: "All products", href: "/products" }}
            />
            <ProductGrid className="mt-8" products={related} />
          </section>
        ) : null}
      </div>
    </main>
  );
}
