"use client";

import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";

import {
  CatalogFilters,
  type CatalogFiltersProps,
} from "@/components/catalog/catalog-filters";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

interface CatalogFilterSheetProps
  extends Omit<CatalogFiltersProps, "onNavigate" | "className"> {
  activeCount: number;
}

export function CatalogFilterSheet({
  activeCount,
  ...filterProps
}: CatalogFilterSheetProps) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="outline"
          className="h-10 rounded-full px-4 text-sm font-semibold lg:hidden"
        >
          <SlidersHorizontal aria-hidden className="size-4" />
          Filters
          {activeCount > 0 ? (
            <span className="ml-1 grid min-w-5 place-items-center rounded-full bg-terracotta px-1.5 text-[0.65rem] font-bold text-terracotta-foreground">
              {activeCount}
            </span>
          ) : null}
        </Button>
      </SheetTrigger>

      <SheetContent
        side="left"
        className="w-full overflow-y-auto sm:max-w-sm"
      >
        <SheetHeader>
          <SheetTitle>Filter products</SheetTitle>
          <SheetDescription>
            Refine by category, brand, price, and rating.
          </SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-8">
          <CatalogFilters
            {...filterProps}
            key={filterProps.baseParams}
            onNavigate={() => setOpen(false)}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
