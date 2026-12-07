import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";

interface CatalogErrorStateProps {
  title: string;
  description: string;
  retryHref: string;
  className?: string;
}

/**
 * Inline error for a catalog page whose data could not be loaded. A full
 * document reload is used for retry so the server-side cache is bypassed.
 */
export function CatalogErrorState({
  title,
  description,
  retryHref,
  className,
}: CatalogErrorStateProps) {
  return (
    <div className={className}>
      <ErrorState
        title={title}
        description={description}
        action={
          <Button asChild variant="outline" className="h-10 px-5">
            <a href={retryHref}>Try again</a>
          </Button>
        }
      />
    </div>
  );
}
