"use client";

import { useTransition, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";

import { sortOptions } from "@/lib/catalog/url";
import { cn } from "@/lib/utils";

interface CatalogSortProps {
  pathname: string;
  baseParams: string;
  value: string;
  className?: string;
}

export function CatalogSort({
  pathname,
  baseParams,
  value,
  className,
}: CatalogSortProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function handleChange(event: ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value;
    const params = new URLSearchParams(baseParams);

    if (next === "-createdAt") params.delete("sort");
    else params.set("sort", next);

    params.delete("page");

    const query = params.toString();
    startTransition(() => {
      router.push(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    });
  }

  return (
    <div className={cn("relative", className)}>
      <label htmlFor="catalog-sort" className="sr-only">
        Sort products
      </label>
      <select
        id="catalog-sort"
        value={value}
        onChange={handleChange}
        disabled={pending}
        className="h-10 w-full min-w-44 appearance-none rounded-full border border-border bg-background px-4 pr-9 text-sm font-medium text-forest outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-60"
      >
        {sortOptions.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  );
}
