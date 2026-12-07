"use client";

import { useEffect } from "react";

import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";
import { toSafeLog } from "@/lib/logging/safe-error";

interface RouteErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
  title: string;
  description: string;
}

export function RouteError({
  error,
  reset,
  title,
  description,
}: RouteErrorProps) {
  useEffect(() => {
    console.error("[catalog] Route error", toSafeLog(error));
  }, [error]);

  return (
    <main
      id="main-content"
      className="mx-auto grid min-h-[60vh] max-w-4xl place-items-center px-4 py-16 sm:px-6 lg:px-8"
    >
      <ErrorState
        title={title}
        description={description}
        action={
          <Button onClick={reset} className="h-10 px-5">
            Try again
          </Button>
        }
      />
    </main>
  );
}
