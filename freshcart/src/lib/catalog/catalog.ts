import "server-only";

import { apiRequest } from "@/lib/api/client";
import type {
  ApiListResponse,
  Brand,
  Category,
  Product,
  Subcategory,
} from "@/types/api";

export interface CatalogSnapshot {
  products: Product[];
  categories: Category[];
  brands: Brand[];
  subcategories: Subcategory[];
  fetchedAt: number;
}

const PAGE_SIZE = 50;
const MAX_PAGES = 20;
const TTL_MS = 5 * 60 * 1000;

async function fetchAllPages<T>(url: string): Promise<T[]> {
  const all: T[] = [];

  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const response = await apiRequest<ApiListResponse<T>>({
      url,
      method: "GET",
      params: { limit: PAGE_SIZE, page },
    });

    if (!Array.isArray(response.data)) break;
    all.push(...response.data);

    const meta = response.metadata;
    if (meta?.numberOfPages) {
      if (page >= meta.numberOfPages) break;
      continue;
    }
    if (meta?.nextPage) continue;
    if (response.data.length < PAGE_SIZE) break;
  }

  return all;
}

async function loadCatalog(): Promise<CatalogSnapshot> {
  const [products, categories, brands, subcategories] = await Promise.all([
    fetchAllPages<Product>("/v1/products"),
    fetchAllPages<Category>("/v1/categories"),
    fetchAllPages<Brand>("/v1/brands"),
    fetchAllPages<Subcategory>("/v1/subcategories"),
  ]);

  return {
    products,
    categories,
    brands,
    subcategories,
    fetchedAt: Date.now(),
  };
}

let snapshot: CatalogSnapshot | null = null;
let pending: Promise<CatalogSnapshot> | null = null;

/**
 * Cached catalogue used by search and filter routes.
 *
 * The upstream keyword search is broken, so the whole (small) catalogue is
 * fetched once, kept in memory for five minutes, and filtered locally. A single
 * in-flight promise prevents concurrent requests from stampeding the API.
 */
export async function getCatalog(): Promise<CatalogSnapshot> {
  if (snapshot && Date.now() - snapshot.fetchedAt < TTL_MS) {
    return snapshot;
  }

  if (!pending) {
    pending = loadCatalog()
      .then((next) => {
        snapshot = next;
        return next;
      })
      .finally(() => {
        pending = null;
      });
  }

  return pending;
}

export function findCategory(
  catalog: CatalogSnapshot,
  idOrSlug: string,
): Category | null {
  return (
    catalog.categories.find(
      (category) =>
        category._id === idOrSlug || category.slug === idOrSlug,
    ) ?? null
  );
}

export function findBrand(
  catalog: CatalogSnapshot,
  idOrSlug: string,
): Brand | null {
  return (
    catalog.brands.find(
      (brand) => brand._id === idOrSlug || brand.slug === idOrSlug,
    ) ?? null
  );
}
