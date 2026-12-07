/**
 * Centralised TanStack Query keys. Feature modules import these instead of
 * hand-writing arrays, so invalidations stay consistent.
 */
export const queryKeys = {
  session: ["session"] as const,
  cart: ["cart"] as const,
  wishlist: ["wishlist"] as const,
  addresses: ["addresses"] as const,
  orders: ["orders"] as const,
  checkoutConfirmation: (markerKey: string) =>
    ["checkout-confirmation", markerKey] as const,
  order: (orderId: string) => ["orders", orderId] as const,
  products: (params: Record<string, string | number | undefined>) =>
    ["products", params] as const,
  product: (productId: string) => ["product", productId] as const,
  reviews: (productId: string) => ["reviews", productId] as const,
  categories: ["categories"] as const,
  category: (categoryId: string) => ["category", categoryId] as const,
  subcategories: (categoryId?: string) =>
    ["subcategories", categoryId ?? "all"] as const,
  brands: ["brands"] as const,
  brand: (brandId: string) => ["brand", brandId] as const,
  catalogFilters: ["catalog", "filters"] as const,
} as const;
