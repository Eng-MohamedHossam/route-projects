"use client";

import { RouteError } from "@/components/catalog/route-error";

export default function BrandsError({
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
      title="Brands didn't load"
      description="Something interrupted the brand directory. Try again, or browse all products while the store service recovers."
    />
  );
}
