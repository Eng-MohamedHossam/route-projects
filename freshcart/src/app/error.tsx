"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { toSafeLog } from "@/lib/logging/safe-error";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[app] Render error", toSafeLog(error));
  }, [error]);

  return (
    <main className="grid min-h-[60vh] place-items-center px-6 py-16">
      <div className="max-w-md text-center">
        <p className="text-sm font-semibold tracking-[0.18em] text-terracotta uppercase">
          Something went wrong
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-forest">
          We hit an unexpected problem.
        </h1>
        <p className="mt-4 text-muted-foreground">
          Try again in a moment. If it keeps happening, the store service may be
          temporarily unavailable.
        </p>
        <Button onClick={reset} className="mt-8 h-11 px-6">
          Try again
        </Button>
      </div>
    </main>
  );
}
