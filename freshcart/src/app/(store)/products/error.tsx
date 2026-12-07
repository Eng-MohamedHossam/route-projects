"use client";

import { RouteError } from "@/components/catalog/route-error";

export default function ProductsError({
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
      title="The catalogue didn't load"
      description="Something interrupted the product catalogue. Try again, or return to the homepage while the store service recovers."
    />
  );
}
