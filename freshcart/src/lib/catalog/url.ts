import type { CatalogSort } from "@/types/api";

export const PRODUCTS_PER_PAGE = 12;
export const MAX_PRODUCTS_PER_PAGE = 50;

/** Sort options that the cached query engine genuinely supports. */
export const sortOptions = [
  { value: "-createdAt", label: "Newest first" },
  { value: "price", label: "Price: low to high" },
  { value: "-price", label: "Price: high to low" },
  { value: "-ratingsAverage", label: "Top rated" },
  { value: "-sold", label: "Best selling" },
  { value: "title", label: "Name: A–Z" },
] as const satisfies ReadonlyArray<{ value: CatalogSort; label: string }>;

export const ratingOptions = [
  { value: "4", label: "4 stars & up" },
  { value: "3", label: "3 stars & up" },
  { value: "2", label: "2 stars & up" },
] as const;

export const FILTER_KEYS = [
  "keyword",
  "category",
  "category[in]",
  "subcategory",
  "brand",
  "minPrice",
  "maxPrice",
  "minRating",
] as const;

export type SearchParamsRecord = Record<
  string,
  string | string[] | undefined
>;

/**
 * Normalises the App Router `searchParams` object (or an existing
 * URLSearchParams) into one mutable URLSearchParams instance.
 */
export function toSearchParams(
  input: SearchParamsRecord | URLSearchParams,
): URLSearchParams {
  if (input instanceof URLSearchParams) return new URLSearchParams(input);

  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(input)) {
    if (Array.isArray(value)) {
      for (const item of value) params.append(key, item);
    } else if (value !== undefined) {
      params.set(key, value);
    }
  }

  return params;
}

/**
 * Builds a catalog URL while preserving unrelated parameters. Passing `null`
 * or an empty string removes a parameter, which is how filter chips clear
 * themselves.
 */
export function buildCatalogHref(
  pathname: string,
  params: URLSearchParams,
  updates: Record<string, string | number | null | undefined> = {},
): string {
  const next = new URLSearchParams(params);

  for (const [key, value] of Object.entries(updates)) {
    const text = value === null || value === undefined ? "" : String(value).trim();
    if (text === "") next.delete(key);
    else next.set(key, text);
  }

  const query = next.toString();
  return query ? `${pathname}?${query}` : pathname;
}

export function pageFromParams(params: URLSearchParams): number {
  const raw = Number(params.get("page"));
  return Number.isFinite(raw) && raw > 0 ? Math.trunc(raw) : 1;
}

export function limitFromParams(params: URLSearchParams): number {
  const raw = Number(params.get("limit"));
  return Number.isFinite(raw) && raw > 0
    ? Math.min(MAX_PRODUCTS_PER_PAGE, Math.trunc(raw))
    : PRODUCTS_PER_PAGE;
}

export function activeFilterCount(params: URLSearchParams): number {
  return FILTER_KEYS.filter((key) => {
    const value = params.get(key);
    return value !== null && value.trim() !== "";
  }).length;
}

export function sortLabel(value: string | null | undefined): string {
  return (
    sortOptions.find((option) => option.value === value)?.label ??
    sortOptions[0].label
  );
}

/** Formats a page range such as "13–24 of 56 products". */
export function resultRange(
  currentPage: number,
  limit: number,
  total: number,
): { start: number; end: number } {
  if (total === 0) return { start: 0, end: 0 };
  const start = (currentPage - 1) * limit + 1;
  return { start, end: Math.min(currentPage * limit, total) };
}
