import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { buildCatalogHref } from "@/lib/catalog/url";
import { cn } from "@/lib/utils";

interface PaginationProps {
  pathname: string;
  params: URLSearchParams;
  currentPage: number;
  numberOfPages: number;
  className?: string;
}

function pageItems(
  currentPage: number,
  numberOfPages: number,
): Array<number | "ellipsis"> {
  if (numberOfPages <= 7) {
    return Array.from({ length: numberOfPages }, (_, index) => index + 1);
  }

  const items: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(numberOfPages - 1, currentPage + 1);

  if (start > 2) items.push("ellipsis");

  for (let page = start; page <= end; page += 1) items.push(page);

  if (end < numberOfPages - 1) items.push("ellipsis");

  items.push(numberOfPages);
  return items;
}

const pageBase =
  "inline-flex h-10 min-w-10 items-center justify-center rounded-full border px-3 text-sm font-semibold transition-colors focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";

export function Pagination({
  pathname,
  params,
  currentPage,
  numberOfPages,
  className,
}: PaginationProps) {
  if (numberOfPages <= 1) return null;

  function hrefFor(page: number) {
    return buildCatalogHref(pathname, params, {
      page: page <= 1 ? null : page,
    });
  }

  const items = pageItems(currentPage, numberOfPages);

  return (
    <nav
      aria-label="Pagination"
      className={cn(
        "mt-10 flex flex-wrap items-center justify-center gap-1.5",
        className,
      )}
    >
      {currentPage > 1 ? (
        <Link
          href={hrefFor(currentPage - 1)}
          prefetch={false}
          aria-label="Previous page"
          className={cn(
            pageBase,
            "border-border bg-background text-forest hover:border-terracotta/40 hover:text-terracotta",
          )}
        >
          <ChevronLeft aria-hidden className="size-4" />
          <span className="hidden sm:inline">Previous</span>
        </Link>
      ) : (
        <span
          aria-disabled="true"
          className={cn(
            pageBase,
            "cursor-not-allowed border-border/60 bg-muted/40 text-muted-foreground/60",
          )}
        >
          <ChevronLeft aria-hidden className="size-4" />
          <span className="hidden sm:inline">Previous</span>
        </span>
      )}

      {items.map((item, index) =>
        item === "ellipsis" ? (
          <span
            key={`ellipsis-${index}`}
            aria-hidden
            className="grid size-10 place-items-center text-sm text-muted-foreground"
          >
            …
          </span>
        ) : (
          <Link
            key={item}
            href={hrefFor(item)}
            prefetch={false}
            aria-label={`Page ${item}`}
            aria-current={item === currentPage ? "page" : undefined}
            className={cn(
              pageBase,
              item === currentPage
                ? "border-forest bg-forest text-cream"
                : "border-border bg-background text-forest hover:border-terracotta/40 hover:text-terracotta",
            )}
          >
            {item}
          </Link>
        ),
      )}

      {currentPage < numberOfPages ? (
        <Link
          href={hrefFor(currentPage + 1)}
          prefetch={false}
          aria-label="Next page"
          className={cn(
            pageBase,
            "border-border bg-background text-forest hover:border-terracotta/40 hover:text-terracotta",
          )}
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight aria-hidden className="size-4" />
        </Link>
      ) : (
        <span
          aria-disabled="true"
          className={cn(
            pageBase,
            "cursor-not-allowed border-border/60 bg-muted/40 text-muted-foreground/60",
          )}
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight aria-hidden className="size-4" />
        </span>
      )}
    </nav>
  );
}
