import { Star, StarHalf } from "lucide-react";

import { cn } from "@/lib/utils";

interface RatingStarsProps {
  rating: number;
  className?: string;
  starClassName?: string;
}

/**
 * Read-only star display. The accessible label lives on the wrapper so screen
 * readers get one value instead of five decorative icons.
 */
export function RatingStars({
  rating,
  className,
  starClassName,
}: RatingStarsProps) {
  const value = Number.isFinite(rating) ? Math.max(0, Math.min(5, rating)) : 0;
  const rounded = Math.round(value * 2) / 2;

  return (
    <span
      role="img"
      aria-label={`${value.toFixed(1)} out of 5 stars`}
      className={cn("inline-flex items-center gap-0.5", className)}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const full = rounded >= star;
        const half = !full && rounded >= star - 0.5;

        if (half) {
          return (
            <StarHalf
              key={star}
              aria-hidden
              className={cn(
                "size-3.5 fill-terracotta text-terracotta",
                starClassName,
              )}
            />
          );
        }

        return (
          <Star
            key={star}
            aria-hidden
            className={cn(
              "size-3.5",
              full
                ? "fill-terracotta text-terracotta"
                : "fill-transparent text-border",
              starClassName,
            )}
          />
        );
      })}
    </span>
  );
}
