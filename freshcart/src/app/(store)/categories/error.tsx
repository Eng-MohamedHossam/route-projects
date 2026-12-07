"use client";

import { RouteError } from "@/components/catalog/route-error";

export default function CategoriesError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteError
      error={error}
      reset={reset}
      title="Categories didn't load"
      description="Something interrupted the category directory. Try again, or browse all products while the store service recovers."
    />
  );
}
