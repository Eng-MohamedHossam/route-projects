import { z } from "zod";

export const createReviewSchema = z.object({
  review: z
    .string()
    .trim()
    .min(3, "Write at least 3 characters.")
    .max(500, "Keep your review under 500 characters."),
  rating: z
    .number()
    .int("Choose a whole number of stars.")
    .min(1, "Choose at least 1 star.")
    .max(5, "Choose at most 5 stars."),
});
