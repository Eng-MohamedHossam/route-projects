import { z } from "zod";

/**
 * MongoDB ObjectIds are 24 hexadecimal characters. Validating this before the
 * upstream call prevents CastError responses and keeps internal details out of
 * the BFF.
 */
export const productIdSchema = z
  .string()
  .regex(/^[a-f0-9]{24}$/i, "Invalid product id.");

export const addToCartSchema = z.object({
  productId: productIdSchema,
});

export const updateCartItemSchema = z.object({
  count: z
    .number({ error: "Enter a quantity." })
    .int("Quantity must be a whole number.")
    .positive("Quantity must be at least 1."),
});

export function parseProductId(value: string): string | null {
  const parsed = productIdSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
