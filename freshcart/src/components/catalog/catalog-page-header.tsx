import type { ReactNode } from "react";

import {
  CatalogBreadcrumbs,
  type CatalogBreadcrumb,
} from "@/components/catalog/catalog-breadcrumbs";
import { cn } from "@/lib/utils";

interface CatalogPageHeaderProps {
  breadcrumbs: CatalogBreadcrumb[];
  eyebrow?: string;
  title: string;
  description?: string;
  media?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/**
 * Shared header band for catalog routes. It keeps the breadcrumb, eyebrow,
 * heading, and actions visually consistent across products, categories, and
 * brands.
 */
export function CatalogPageHeader({
  breadcrumbs,
  eyebrow,
  title,
  description,
  media,
  children,
  className,
}: CatalogPageHeaderProps) {
  return (
    <section
      className={cn(
        "border-b border-border/70 bg-secondary/40",
        className,
      )}
    >
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <CatalogBreadcrumbs items={breadcrumbs} />

        <div
          className={cn(
            "mt-6 flex flex-col gap-6",
            media && "sm:flex-row sm:items-center",
          )}
        >
          {media ? <div className="shrink-0">{media}</div> : null}

          <div className="flex flex-1 flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              {eyebrow ? (
                <p className="text-[0.7rem] font-semibold tracking-[0.24em] text-terracotta uppercase">
                  {eyebrow}
                </p>
              ) : null}
              <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
                {title}
              </h1>
              {description ? (
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
                  {description}
                </p>
              ) : null}
            </div>

            {children ? <div className="shrink-0">{children}</div> : null}
          </div>
        </div>
      </div>
    </section>
  );
}
