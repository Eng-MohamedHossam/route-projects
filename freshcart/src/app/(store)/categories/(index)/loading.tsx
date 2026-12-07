import { CategoryCardSkeleton } from "@/components/shared/category-card";
import { Skeleton } from "@/components/ui/skeleton";

export default function CategoriesLoading() {
  return (
    <main id="main-content" aria-busy="true">
      <section className="border-b border-border/70 bg-secondary/40">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <Skeleton className="h-4 w-52 rounded-full" />
          <Skeleton className="mt-7 h-3 w-32 rounded-full" />
          <Skeleton className="mt-3 h-9 w-64 max-w-full rounded-full" />
          <Skeleton className="mt-3 h-4 w-full max-w-xl rounded-full" />
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, index) => (
            <CategoryCardSkeleton key={index} />
          ))}
        </div>
      </div>
    </main>
  );
}
