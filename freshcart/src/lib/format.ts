const priceFormatter = new Intl.NumberFormat("en-EG", {
  style: "currency",
  currency: "EGP",
  currencyDisplay: "narrowSymbol",
  maximumFractionDigits: 0,
});

const compactFormatter = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});

/** Route prices are plain EGP numbers (see API_MAP.md). */
export function formatPrice(value: number) {
  return priceFormatter.format(Number.isFinite(value) ? value : 0);
}

export function formatCompact(value: number) {
  return compactFormatter.format(Number.isFinite(value) ? value : 0);
}

/** Up to two initials for avatar fallbacks. */
export function initialsOf(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "FC"
  );
}
