import { z } from "zod";

/**
 * Address-book field rules.
 *
 * These intentionally mirror the checkout shipping-address contract so a saved
 * address can always be selected at checkout under the same constraints.
 */
const name = z.string().trim().max(60, "Use 60 characters or fewer.");

const details = z
  .string()
  .trim()
  .min(5, "Enter a street address.")
  .max(200, "Use 200 characters or fewer.");

const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9\s-]{7,18}$/, "Enter a valid phone number.");

const city = z
  .string()
  .trim()
  .min(2, "Enter a city.")
  .max(60, "Use 60 characters or fewer.");

/** Form schema. Optional fields stay as strings for React Hook Form. */
export const addressFormSchema = z.object({
  name,
  details,
  phone,
  city,
});

export type AddressFormValues = z.infer<typeof addressFormSchema>;

/**
 * BFF schema. The upstream accepts `{}` and creates a blank address, so this is
 * the only real validation gate before the mutation. An empty optional name is
 * normalised away rather than stored as an empty string.
 */
export const addressInputSchema = z
  .object({
    name: name.optional(),
    details,
    phone,
    city,
  })
  .transform((value) => ({
    ...(value.name ? { name: value.name } : {}),
    details: value.details,
    phone: value.phone,
    city: value.city,
  }));

export type AddressInput = z.output<typeof addressInputSchema>;

/**
 * MongoDB ObjectIds are 24 hexadecimal characters. Validating this before the
 * upstream call prevents the upstream CastError (a 500) and keeps internal
 * details out of the BFF.
 */
export const addressIdSchema = z
  .string()
  .regex(/^[a-f0-9]{24}$/i, "Invalid address id.");

export function parseAddressId(value: string): string | null {
  const parsed = addressIdSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
