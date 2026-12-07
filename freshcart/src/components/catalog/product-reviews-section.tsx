import { ProductReviews } from "@/components/catalog/product-reviews";
import { ApiError, apiRequest } from "@/lib/api/client";
import { toSafeLog } from "@/lib/logging/safe-error";
import type { ApiListResponse, Review } from "@/types/api";

interface ProductReviewsSectionProps {
  productId: string;
  average: number;
  ratingsQuantity: number;
}

/**
 * Fetches the review feed separately from the product so a slow or failing
 * reviews endpoint never blocks the product detail shell.
 */
export async function ProductReviewsSection({
  productId,
  average,
  ratingsQuantity,
}: ProductReviewsSectionProps) {
  let reviews: Review[] = [];
  let total = ratingsQuantity;
  let failed = false;

  try {
    const response = await apiRequest<ApiListResponse<Review>>({
      url: `/v1/products/${encodeURIComponent(productId)}/reviews`,
      method: "GET",
      params: { page: 1, limit: 6 },
    });

    reviews = Array.isArray(response.data) ? response.data : [];
    total =
      typeof response.results === "number" ? response.results : reviews.length;
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) {
      console.error("[product] Reviews unavailable", toSafeLog(error));
      failed = true;
    }
  }

  return (
    <ProductReviews
      reviews={reviews}
      total={total}
      average={average}
      failed={failed}
    />
  );
}
