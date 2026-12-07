"use client";

import {
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Search, X } from "lucide-react";

import { RatingStars } from "@/components/shared/rating-stars";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FILTER_KEYS, ratingOptions } from "@/lib/catalog/url";
import { cn } from "@/lib/utils";

export interface CatalogFilterOption {
  _id: string;
  name: string;
  count: number;
}

export interface CatalogFilterValues {
  keyword: string;
  category: string;
  brand: string;
  minPrice: string;
  maxPrice: string;
  minRating: string;
}

export interface CatalogFiltersProps {
  pathname: string;
  baseParams: string;
  categories: CatalogFilterOption[];
  brands: CatalogFilterOption[];
  current: CatalogFilterValues;
  onNavigate?: () => void;
  className?: string;
}

function FilterSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-border/70 pt-5 first:border-t-0 first:pt-0">
      <h2 className="text-[0.68rem] font-semibold tracking-[0.2em] text-forest uppercase">
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

const optionClass =
  "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:opacity-60";

export function CatalogFilters({
  pathname,
  baseParams,
  categories,
  brands,
  current,
  onNavigate,
  className,
}: CatalogFiltersProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [keyword, setKeyword] = useState(current.keyword);
  const [minPrice, setMinPrice] = useState(current.minPrice);
  const [maxPrice, setMaxPrice] = useState(current.maxPrice);

  const hasFilters = Boolean(
    current.keyword ||
      current.category ||
      current.brand ||
      current.minPrice ||
      current.maxPrice ||
      current.minRating,
  );

  function navigate(params: URLSearchParams) {
    const query = params.toString();
    startTransition(() => {
      router.push(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    });
    onNavigate?.();
  }

  function apply(
    updates: Record<string, string | null>,
    resetPage = true,
  ) {
    const params = new URLSearchParams(baseParams);

    for (const [key, value] of Object.entries(updates)) {
      const text = value?.trim() ?? "";
      if (text === "") params.delete(key);
      else params.set(key, text);
    }

    if (resetPage) params.delete("page");
    navigate(params);
  }

  function clearAll() {
    const params = new URLSearchParams(baseParams);
    for (const key of FILTER_KEYS) params.delete(key);
    params.delete("page");
    navigate(params);
  }

  function submitPrice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    let nextMin = minPrice.trim();
    let nextMax = maxPrice.trim();

    if (
      nextMin !== "" &&
      nextMax !== "" &&
      Number(nextMin) > Number(nextMax)
    ) {
      [nextMin, nextMax] = [nextMax, nextMin];
      setMinPrice(nextMin);
      setMaxPrice(nextMax);
    }

    apply({
      minPrice: nextMin === "" ? null : nextMin,
      maxPrice: nextMax === "" ? null : nextMax,
    });
  }

  return (
    <div className={cn("space-y-6", className)} aria-busy={pending}>
      <span className="sr-only" role="status">
        {pending ? "Updating filters…" : ""}
      </span>

      <FilterSection title="Search">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            apply({ keyword: keyword.trim() || null });
          }}
          className="flex gap-2"
        >
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Search products"
              aria-label="Search products"
              className="h-10 pl-9"
            />
            {keyword ? (
              <button
                type="button"
                onClick={() => setKeyword("")}
                aria-label="Clear search text"
                className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-forest"
              >
                <X aria-hidden className="size-3.5" />
              </button>
            ) : null}
          </div>
          <Button
            type="submit"
            variant="outline"
            className="h-10 shrink-0 px-4"
            disabled={pending}
          >
            Go
          </Button>
        </form>
      </FilterSection>

      <FilterSection title="Category">
        <div role="group" aria-label="Category filter" className="space-y-0.5">
          <button
            type="button"
            onClick={() => apply({ category: null })}
            aria-pressed={!current.category}
            disabled={pending}
            className={cn(
              optionClass,
              !current.category
                ? "bg-secondary font-semibold text-forest"
                : "text-muted-foreground hover:bg-muted/70 hover:text-forest",
            )}
          >
            <span>All categories</span>
          </button>

          {categories.map((category) => {
            const active = current.category === category._id;

            return (
              <button
                key={category._id}
                type="button"
                onClick={() =>
                  apply({ category: active ? null : category._id })
                }
                aria-pressed={active}
                disabled={pending}
                className={cn(
                  optionClass,
                  active
                    ? "bg-secondary font-semibold text-forest"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-forest",
                )}
              >
                <span className="min-w-0 truncate">{category.name}</span>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-[0.65rem] font-semibold",
                    active
                      ? "bg-forest text-cream"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {category.count}
                </span>
              </button>
            );
          })}
        </div>
      </FilterSection>

      <FilterSection title="Brand">
        <label htmlFor="catalog-brand-filter" className="sr-only">
          Brand
        </label>
        <div className="relative">
          <select
            id="catalog-brand-filter"
            value={current.brand}
            onChange={(event) =>
              apply({ brand: event.target.value || null })
            }
            disabled={pending}
            className="h-10 w-full appearance-none rounded-xl border border-input bg-background px-3 pr-9 text-sm text-forest outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60"
          >
            <option value="">All brands</option>
            {brands.map((brand) => (
              <option key={brand._id} value={brand._id}>
                {brand.name} ({brand.count})
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
        </div>
      </FilterSection>

      <FilterSection title="Price (EGP)">
        <form onSubmit={submitPrice} className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="catalog-min-price" className="sr-only">
                Minimum price in EGP
              </label>
              <Input
                id="catalog-min-price"
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="Min"
                value={minPrice}
                onChange={(event) => setMinPrice(event.target.value)}
                className="h-10"
              />
            </div>
            <div>
              <label htmlFor="catalog-max-price" className="sr-only">
                Maximum price in EGP
              </label>
              <Input
                id="catalog-max-price"
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="Max"
                value={maxPrice}
                onChange={(event) => setMaxPrice(event.target.value)}
                className="h-10"
              />
            </div>
          </div>
          <Button
            type="submit"
            variant="outline"
            className="h-10 w-full"
            disabled={pending}
          >
            Apply price
          </Button>
        </form>
      </FilterSection>

      <FilterSection title="Rating">
        <div role="group" aria-label="Minimum rating" className="space-y-0.5">
          <button
            type="button"
            onClick={() => apply({ minRating: null })}
            aria-pressed={!current.minRating}
            disabled={pending}
            className={cn(
              optionClass,
              !current.minRating
                ? "bg-secondary font-semibold text-forest"
                : "text-muted-foreground hover:bg-muted/70 hover:text-forest",
            )}
          >
            <span>Any rating</span>
          </button>

          {ratingOptions.map((option) => {
            const active = current.minRating === option.value;

            return (
              <button
                key={option.value}
                type="button"
                onClick={() =>
                  apply({ minRating: active ? null : option.value })
                }
                aria-pressed={active}
                disabled={pending}
                className={cn(
                  optionClass,
                  active
                    ? "bg-secondary font-semibold text-forest"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-forest",
                )}
              >
                <span className="inline-flex items-center gap-2">
                  <RatingStars rating={Number(option.value)} />
                  <span>{option.label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </FilterSection>

      {hasFilters ? (
        <Button
          type="button"
          variant="ghost"
          onClick={clearAll}
          disabled={pending}
          className="h-9 w-full justify-center text-xs font-semibold text-terracotta hover:bg-terracotta/10 hover:text-terracotta"
        >
          Clear all filters
        </Button>
      ) : null}
    </div>
  );
}
