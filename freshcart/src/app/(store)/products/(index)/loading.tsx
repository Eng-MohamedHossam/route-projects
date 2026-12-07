import { ProductGridSkeleton } from "@/components/shared/product-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export default function ProductsLoading() {
  return (
    <main id="main-content" aria-busy="true">
      <section className="border-b border-border/70 bg-secondary/40">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <Skeleton className="h-4 w-52 rounded-full" />
          <Skeleton className="mt-7 h-3 w-28 rounded-full" />
          <Skeleton className="mt-3 h-9 w-64 max-w-full rounded-full" />
          <Skeleton className="mt-3 h-4 w-full max-w-xl rounded-full" />
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <div className="lg:grid lg:grid-cols-[17rem_1fr] lg:gap-10 xl:grid-cols-[18rem_1fr]">
          <aside className="hidden lg:block">
            <div className="rounded-3xl border border-border/80 bg-card p-5">
              <Skeleton className="h-3 w-20 rounded-full" />
              <Skeleton className="mt-4 h-10 w-full rounded-xl" />
              <Skeleton className="mt-6 h-3 w-24 rounded-full" />
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton
                  key={index}
                  className="mt-2 h-9 w-full rounded-xl"
                />
              ))}
              <Skeleton className="mt-6 h-3 w-16 rounded-full" />
              <Skeleton className="mt-4 h-10 w-full rounded-xl" />
            </div>
          </aside>

          <div>
            <div className="flex items-center justify-between gap-3">
              <Skeleton className="h-10 w-32 rounded-full lg:hidden" />
              <Skeleton className="h-4 w-40 rounded-full" />
              <Skeleton className="h-10 w-44 rounded-full" />
            </div>
            <ProductGridSkeleton className="mt-8" count={12} />
          </div>
        </div>
      </div>
    </main>
  );
}
