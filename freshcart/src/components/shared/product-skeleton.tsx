import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function ProductSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col", className)} aria-hidden>
      <Skeleton className="aspect-4/5 w-full rounded-3xl" />
      <div className="px-1 pt-4">
        <Skeleton className="h-2.5 w-20 rounded-full" />
        <Skeleton className="mt-3 h-4 w-11/12 rounded-full" />
        <Skeleton className="mt-2 h-4 w-2/3 rounded-full" />
        <div className="mt-4 flex items-center justify-between gap-4">
          <Skeleton className="h-5 w-24 rounded-full" />
          <Skeleton className="h-3 w-16 rounded-full" />
        </div>
      </div>
    </div>
  );
}

export function ProductGridSkeleton({
  count = 8,
  className,
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4",
        className,
      )}
      aria-label="Loading products"
      role="status"
    >
      {Array.from({ length: count }, (_, index) => (
        <ProductSkeleton key={index} />
      ))}
      <span className="sr-only">Loading products…</span>
    </div>
  );
}
