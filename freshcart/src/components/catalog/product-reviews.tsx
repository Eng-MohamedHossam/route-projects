import { MessageSquareText } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { RatingStars } from "@/components/shared/rating-stars";
import { formatCompact } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Review } from "@/types/api";

const dateFormatter = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
});

function reviewerName(review: Review) {
  if (typeof review.user === "string") return "FreshCart customer";
  return review.user?.name?.trim() || "FreshCart customer";
}

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "FC"
  );
}

function reviewDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Recently"
    : dateFormatter.format(date);
}

interface ProductReviewsProps {
  reviews: Review[];
  total: number;
  average: number;
  failed: boolean;
  className?: string;
}

export function ProductReviews({
  reviews,
  total,
  average,
  failed,
  className,
}: ProductReviewsProps) {
  return (
    <section
      id="reviews"
      className={cn("mt-16 scroll-mt-28", className)}
    >
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[0.7rem] font-semibold tracking-[0.24em] text-terracotta uppercase">
            Ratings &amp; reviews
          </p>
          <h2 className="mt-2 font-heading text-2xl font-semibold tracking-tight text-forest sm:text-3xl">
            What shoppers are saying
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            Reviews come from the live product feed. They are shown as
            published by real customers.
          </p>
        </div>

        <div className="flex items-center gap-4 rounded-2xl border border-border/80 bg-card px-4 py-3">
          <p className="font-heading text-3xl font-semibold text-forest">
            {average.toFixed(1)}
          </p>
          <div>
            <RatingStars rating={average} />
            <p className="mt-1 text-xs text-muted-foreground">
              {formatCompact(total)} {total === 1 ? "review" : "reviews"}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-8">
        {failed ? (
          <ErrorState
            title="Reviews are taking a moment"
            description="The product details loaded, but the review feed could not be reached. Please try again shortly."
          />
        ) : reviews.length === 0 ? (
          <EmptyState
            icon={MessageSquareText}
            title="No reviews yet"
            description="This product has not been reviewed yet. Check back later to see what shoppers think."
          />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {reviews.map((review) => {
                const name = reviewerName(review);

                return (
                  <article
                    key={review._id}
                    className="rounded-3xl border border-border/80 bg-card p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-sm font-semibold text-forest">
                          {initials(name)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-forest">
                            {name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {reviewDate(review.createdAt)}
                          </p>
                        </div>
                      </div>
                      <RatingStars
                        rating={review.rating}
                        className="shrink-0"
                      />
                    </div>

                    <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                      {review.review?.trim() || "No comment provided."}
                    </p>
                  </article>
                );
              })}
            </div>

            {total > reviews.length ? (
              <p className="mt-4 text-xs text-muted-foreground">
                Showing the latest {reviews.length} of {formatCompact(total)}{" "}
                reviews.
              </p>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
