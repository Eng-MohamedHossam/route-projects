import { Skeleton } from "@/components/ui/skeleton";

export function ProductReviewsSkeleton() {
  return (
    <section className="mt-16" aria-busy="true" aria-label="Loading reviews">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full max-w-xl">
          <Skeleton className="h-3 w-32 rounded-full" />
          <Skeleton className="mt-3 h-8 w-72 max-w-full rounded-full" />
          <Skeleton className="mt-3 h-4 w-full rounded-full" />
        </div>
        <Skeleton className="h-16 w-40 rounded-2xl" />
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="rounded-3xl border border-border/80 bg-card p-5"
          >
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-full" />
              <div className="w-full">
                <Skeleton className="h-3.5 w-32 rounded-full" />
                <Skeleton className="mt-2 h-3 w-20 rounded-full" />
              </div>
            </div>
            <Skeleton className="mt-4 h-4 w-full rounded-full" />
            <Skeleton className="mt-2 h-4 w-4/5 rounded-full" />
          </div>
        ))}
      </div>
    </section>
  );
}
