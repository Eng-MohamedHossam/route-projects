import { Search } from "lucide-react";

import { cn } from "@/lib/utils";

interface SearchFormProps {
  className?: string;
  id?: string;
}

/**
 * Progressive-enhancement search: a plain GET form, so the keyword is carried
 * in the URL (`/products?keyword=…`) and works without JavaScript. The
 * products page consumes that parameter in Phase 3.
 */
export function SearchForm({ className, id = "site-search" }: SearchFormProps) {
  return (
    <form
      role="search"
      action="/products"
      method="get"
      className={cn("relative flex items-center", className)}
    >
      <label htmlFor={id} className="sr-only">
        Search products
      </label>
      <Search
        aria-hidden
        className="pointer-events-none absolute left-4 size-4 text-muted-foreground"
      />
      <input
        id={id}
        type="search"
        name="keyword"
        autoComplete="off"
        placeholder="Search the catalogue"
        className="h-11 w-full rounded-full border border-border bg-card/85 pr-24 pl-11 text-sm text-foreground shadow-[0_10px_30px_-24px_rgb(18_33_27/0.55)] outline-none transition placeholder:text-muted-foreground focus:border-ring focus:ring-3 focus:ring-ring/20"
      />
      <button
        type="submit"
        className="absolute right-1.5 inline-flex h-8 items-center rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-terracotta focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
      >
        Search
      </button>
    </form>
  );
}
