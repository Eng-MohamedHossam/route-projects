import type {
  Brand,
  CatalogQuery,
  CatalogQueryResult,
  CatalogSort,
  Category,
  Product,
  Subcategory,
} from "@/types/api";

export interface CatalogSource {
  products: Product[];
  categories: Category[];
  brands: Brand[];
  subcategories: Subcategory[];
}

const ALLOWED_SORTS: readonly CatalogSort[] = [
  "price",
  "-price",
  "title",
  "-title",
  "-sold",
  "sold",
  "-ratingsAverage",
  "ratingsAverage",
  "-createdAt",
  "createdAt",
];

function firstValue(searchParams: URLSearchParams, ...keys: string[]) {
  for (const key of keys) {
    const value = searchParams.get(key);
    if (value !== null && value.trim() !== "") return value.trim();
  }
  return undefined;
}

function numberValue(searchParams: URLSearchParams, ...keys: string[]) {
  const raw = firstValue(searchParams, ...keys);
  if (raw === undefined) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

/**
 * Accepts both clean UI params (minPrice) and Route API params (price[gte]).
 */
export function parseCatalogQuery(searchParams: URLSearchParams): CatalogQuery {
  const sortRaw = firstValue(searchParams, "sort");

  return {
    keyword: firstValue(searchParams, "keyword", "q", "search"),
    category: firstValue(searchParams, "category"),
    categories: searchParams
      .getAll("category[in]")
      .map((value) => value.trim())
      .filter(Boolean),
    subcategory: firstValue(searchParams, "subcategory"),
    brand: firstValue(searchParams, "brand"),
    minPrice: numberValue(searchParams, "minPrice", "price[gte]"),
    maxPrice: numberValue(searchParams, "maxPrice", "price[lte]"),
    minRating: numberValue(
      searchParams,
      "minRating",
      "ratingsAverage[gte]",
    ),
    sort: ALLOWED_SORTS.includes(sortRaw as CatalogSort)
      ? (sortRaw as CatalogSort)
      : undefined,
    page: numberValue(searchParams, "page"),
    limit: numberValue(searchParams, "limit"),
  };
}

function matchesRef(
  value: { _id: string; slug: string },
  idOrSlug: string,
) {
  return value._id === idOrSlug || value.slug === idOrSlug;
}

function compareTitle(a: Product, b: Product) {
  return a.title.localeCompare(b.title, "en", { sensitivity: "base" });
}

function compareDate(a: Product, b: Product) {
  return Date.parse(a.createdAt) - Date.parse(b.createdAt);
}

/**
 * Deterministic server-side catalogue filtering, sorting and pagination.
 *
 * The real API ignores `keyword`, so this searches the cached real catalogue
 * across title, description, category, brand and subcategory. Every token in a
 * multi-word query must match somewhere (AND across tokens).
 */
export function queryCatalog(
  source: CatalogSource,
  query: CatalogQuery,
): CatalogQueryResult {
  const keyword = query.keyword?.trim().toLowerCase();
  const tokens = keyword ? keyword.split(/\s+/).filter(Boolean) : [];
  const categoryRef = query.category?.trim();
  const brandRef = query.brand?.trim();
  const subcategoryRef = query.subcategory?.trim();
  const categoryRefs = (query.categories ?? []).filter(Boolean);

  const filtered = source.products.filter((product) => {
    if (tokens.length > 0) {
      const haystack = [
        product.title,
        product.description,
        product.slug,
        product.category?.name,
        product.category?.slug,
        product.brand?.name,
        product.brand?.slug,
        ...product.subcategory.flatMap((sub) => [sub.name, sub.slug]),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      if (!tokens.every((token) => haystack.includes(token))) return false;
    }

    if (categoryRef && !matchesRef(product.category, categoryRef)) {
      return false;
    }

    if (
      categoryRefs.length > 0 &&
      !categoryRefs.some((ref) => matchesRef(product.category, ref))
    ) {
      return false;
    }

    if (brandRef && !matchesRef(product.brand, brandRef)) return false;

    if (
      subcategoryRef &&
      !product.subcategory.some((sub) => matchesRef(sub, subcategoryRef))
    ) {
      return false;
    }

    if (
      typeof query.minPrice === "number" &&
      product.price < query.minPrice
    ) {
      return false;
    }

    if (
      typeof query.maxPrice === "number" &&
      product.price > query.maxPrice
    ) {
      return false;
    }

    if (
      typeof query.minRating === "number" &&
      product.ratingsAverage < query.minRating
    ) {
      return false;
    }

    return true;
  });

  const sort = query.sort ?? "-createdAt";
  const sorted = [...filtered];

  sorted.sort((a, b) => {
    let difference = 0;

    switch (sort) {
      case "price":
        difference = a.price - b.price;
        break;
      case "-price":
        difference = b.price - a.price;
        break;
      case "title":
        difference = compareTitle(a, b);
        break;
      case "-title":
        difference = compareTitle(b, a);
        break;
      case "sold":
        difference = a.sold - b.sold;
        break;
      case "-sold":
        difference = b.sold - a.sold;
        break;
      case "ratingsAverage":
        difference = a.ratingsAverage - b.ratingsAverage;
        break;
      case "-ratingsAverage":
        difference = b.ratingsAverage - a.ratingsAverage;
        break;
      case "createdAt":
        difference = compareDate(a, b);
        break;
      case "-createdAt":
      default:
        difference = compareDate(b, a);
        break;
    }

    return difference !== 0 ? difference : a._id.localeCompare(b._id);
  });

  const page = Math.max(1, Math.trunc(query.page ?? 1));
  const limit = Math.min(50, Math.max(1, Math.trunc(query.limit ?? 12)));
  const total = sorted.length;
  const numberOfPages = Math.max(1, Math.ceil(total / limit));
  const start = (page - 1) * limit;
  const data = start >= total ? [] : sorted.slice(start, start + limit);

  return {
    results: total,
    metadata: {
      currentPage: page,
      numberOfPages,
      limit,
      ...(page < numberOfPages ? { nextPage: page + 1 } : {}),
      ...(page > 1 ? { prevPage: page - 1 } : {}),
    },
    data,
  };
}

export function findProduct(
  source: CatalogSource,
  idOrSlug: string,
): Product | null {
  return (
    source.products.find(
      (product) =>
        product._id === idOrSlug ||
        product.id === idOrSlug ||
        product.slug === idOrSlug,
    ) ?? null
  );
}

export function findCategory(
  source: CatalogSource,
  idOrSlug: string,
): Category | null {
  return (
    source.categories.find(
      (category) =>
        category._id === idOrSlug || category.slug === idOrSlug,
    ) ?? null
  );
}

export function findBrand(
  source: CatalogSource,
  idOrSlug: string,
): Brand | null {
  return (
    source.brands.find(
      (brand) => brand._id === idOrSlug || brand.slug === idOrSlug,
    ) ?? null
  );
}

export function findSubcategory(
  source: CatalogSource,
  idOrSlug: string,
): Subcategory | null {
  return (
    source.subcategories.find(
      (subcategory) =>
        subcategory._id === idOrSlug || subcategory.slug === idOrSlug,
    ) ?? null
  );
}
