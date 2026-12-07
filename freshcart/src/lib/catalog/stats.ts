import type { Product, Subcategory } from "@/types/api";

/** Counts real catalogue products per category id. */
export function productCountsByCategory(
  products: Product[],
): Map<string, number> {
  const counts = new Map<string, number>();

  for (const product of products) {
    const id = product.category?._id;
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  return counts;
}

/** Counts real catalogue products per brand id. */
export function productCountsByBrand(products: Product[]): Map<string, number> {
  const counts = new Map<string, number>();

  for (const product of products) {
    const id = product.brand?._id;
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }

  return counts;
}

/** Counts real catalogue products per subcategory id. */
export function productCountsBySubcategory(
  products: Product[],
): Map<string, number> {
  const counts = new Map<string, number>();

  for (const product of products) {
    for (const subcategory of product.subcategory ?? []) {
      counts.set(subcategory._id, (counts.get(subcategory._id) ?? 0) + 1);
    }
  }

  return counts;
}

/** Subcategory.category can be an id string or a populated object. */
export function categoryIdOf(subcategory: Subcategory): string {
  return typeof subcategory.category === "string"
    ? subcategory.category
    : subcategory.category._id;
}
