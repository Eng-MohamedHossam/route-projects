import type { Metadata } from "next";
import Link from "next/link";
import { Store } from "lucide-react";

import { CatalogErrorState } from "@/components/catalog/catalog-error-state";
import { CatalogPageHeader } from "@/components/catalog/catalog-page-header";
import { BrandCard } from "@/components/shared/brand-card";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { getCatalog } from "@/lib/catalog/catalog";
import { productCountsByBrand } from "@/lib/catalog/stats";
import { toSafeLog } from "@/lib/logging/safe-error";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Brands",
  description:
    "Browse every brand in the FreshCart catalogue, with live product counts from the real Route product feed.",
};

export default async function BrandsPage() {
  const catalog = await getCatalog().catch((error) => {
    console.error("[brands] Catalogue unavailable", toSafeLog(error));
    return null;
  });

  if (!catalog) {
    return (
      <main id="main-content">
        <CatalogPageHeader
          breadcrumbs={[
            { label: "Home", href: "/" },
            { label: "Brands" },
          ]}
          eyebrow="Browse the catalogue"
          title="Shop by brand"
          description="Find the makers behind the catalogue."
        />
        <CatalogErrorState
          title="Brands are taking a moment"
          description="We couldn't reach the store service just now. Try again, or browse all products instead."
          retryHref="/brands"
          className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8"
        />
      </main>
    );
  }

  const counts = productCountsByBrand(catalog.products);
  const brands = catalog.brands
    .map((brand) => ({ brand, count: counts.get(brand._id) ?? 0 }))
    .sort(
      (a, b) =>
        b.count - a.count || a.brand.name.localeCompare(b.brand.name),
    );

  return (
    <main id="main-content">
      <CatalogPageHeader
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Brands" },
        ]}
        eyebrow="Browse the catalogue"
        title="Shop by brand"
        description="Every brand in the real catalogue, with live product counts. Open a brand to see everything it makes."
      >
        <p className="inline-flex items-center rounded-full border border-border bg-card px-4 py-2 text-xs font-semibold text-forest">
          {brands.length} {brands.length === 1 ? "brand" : "brands"}
        </p>
      </CatalogPageHeader>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        {brands.length === 0 ? (
          <EmptyState
            icon={Store}
            title="Brands are on their way"
            description="The catalogue has not published any brands yet. Check back shortly."
            action={
              <Button asChild variant="outline" className="h-10 px-5">
                <Link href="/products" prefetch={false}>
                  Browse all products
                </Link>
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {brands.map(({ brand, count }) => (
              <BrandCard key={brand._id} brand={brand} count={count} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
