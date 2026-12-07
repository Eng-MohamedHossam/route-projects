import { Skeleton } from "@/components/ui/skeleton";

export default function OrderDetailLoading() {
  return (
    <main id="main-content">
      <section className="border-b border-border/70 bg-secondary/40">
        <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <Skeleton className="h-9 w-36 rounded-full" />
          <Skeleton className="mt-6 h-4 w-28 rounded-full" />
          <Skeleton className="mt-3 h-10 w-3/4 rounded-2xl" />
          <Skeleton className="mt-3 h-4 w-56 rounded-full" />
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <Skeleton className="h-40 rounded-3xl" />
        <Skeleton className="h-72 rounded-3xl" />
        <Skeleton className="h-44 rounded-3xl" />
        <Skeleton className="h-44 rounded-3xl" />
      </div>
    </main>
  );
}
