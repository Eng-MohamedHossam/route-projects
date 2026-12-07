import Link from "next/link";
import { X } from "lucide-react";

import { buildCatalogHref } from "@/lib/catalog/url";
import { formatPrice } from "@/lib/format";

interface FilterReference {
  _id: string;
  name: string;
  slug?: string;
}

interface ActiveFiltersProps {
  pathname: string;
  params: URLSearchParams;
  categories: FilterReference[];
  brands: FilterReference[];
  subcategories: FilterReference[];
}

interface ActiveFilterEntry {
  key: string;
  label: string;
}

function referenceName(
  references: FilterReference[],
  value: string,
  fallback: string,
) {
  return (
    references.find(
      (reference) => reference._id === value || reference.slug === value,
    )?.name ?? fallback
  );
}

export function ActiveFilters({
  pathname,
  params,
  categories,
  brands,
  subcategories,
}: ActiveFiltersProps) {
  const entries: ActiveFilterEntry[] = [];

  const keyword = params.get("keyword")?.trim();
  if (keyword) entries.push({ key: "keyword", label: `Search: “${keyword}”` });

  const category = params.get("category")?.trim();
  if (category) {
    entries.push({
      key: "category",
      label: referenceName(categories, category, "Selected category"),
    });
  }

  const subcategory = params.get("subcategory")?.trim();
  if (subcategory) {
    entries.push({
      key: "subcategory",
      label: referenceName(subcategories, subcategory, "Selected subcategory"),
    });
  }

  const brand = params.get("brand")?.trim();
  if (brand) {
    entries.push({
      key: "brand",
      label: referenceName(brands, brand, "Selected brand"),
    });
  }

  const minPrice = params.get("minPrice")?.trim();
  if (minPrice) {
    entries.push({
      key: "minPrice",
      label: `From ${formatPrice(Number(minPrice))}`,
    });
  }

  const maxPrice = params.get("maxPrice")?.trim();
  if (maxPrice) {
    entries.push({
      key: "maxPrice",
      label: `Up to ${formatPrice(Number(maxPrice))}`,
    });
  }

  const minRating = params.get("minRating")?.trim();
  if (minRating) {
    entries.push({
      key: "minRating",
      label: `${minRating} stars & up`,
    });
  }

  if (entries.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[0.65rem] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
        Active filters
      </span>

      {entries.map((entry) => (
        <Link
          key={entry.key}
          href={buildCatalogHref(pathname, params, {
            [entry.key]: null,
            page: null,
          })}
          prefetch={false}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-forest transition-colors hover:border-terracotta/40 hover:text-terracotta"
        >
          {entry.label}
          <X aria-hidden className="size-3.5" />
          <span className="sr-only">Remove filter</span>
        </Link>
      ))}

      <Link
        href={buildCatalogHref(pathname, params, {
          keyword: null,
          category: null,
          "category[in]": null,
          subcategory: null,
          brand: null,
          minPrice: null,
          maxPrice: null,
          minRating: null,
          page: null,
        })}
        prefetch={false}
        className="ml-1 text-xs font-semibold text-terracotta underline-offset-4 hover:underline"
      >
        Clear all
      </Link>
    </div>
  );
}
