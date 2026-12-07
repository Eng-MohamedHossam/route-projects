import { z } from "zod";

import {
  CHECKOUT_MAX_ATTEMPTS,
  CHECKOUT_MAX_FINGERPRINT_LENGTH,
  CHECKOUT_MAX_ITEM_COUNT,
  CHECKOUT_MAX_SEQUENCE,
  CHECKOUT_MAX_SUBTOTAL,
} from "@/lib/orders/checkout";

export const MAX_CHECKOUT_BODY_BYTES = 64 * 1024;

/**
 * Shipping details accepted by the upstream cash-order and checkout-session
 * endpoints. The upstream accepts partial/invalid addresses, so the BFF
 * validates the essentials before creating anything.
 */
export const shippingAddressSchema = z
  .object({
    name: z
      .string()
      .trim()
      .max(60, "Use 60 characters or fewer.")
      .optional(),
    details: z
      .string()
      .trim()
      .min(5, "Enter a street address.")
      .max(200, "Use 200 characters or fewer."),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9][0-9\s-]{7,18}$/, "Enter a valid phone number."),
    city: z
      .string()
      .trim()
      .min(2, "Enter a city.")
      .max(60, "Use 60 characters or fewer."),
    postalCode: z
      .string()
      .trim()
      .max(20, "Use 20 characters or fewer.")
      .optional(),
  })
  .transform((value) => ({
    ...(value.name ? { name: value.name } : {}),
    details: value.details,
    phone: value.phone,
    city: value.city,
    ...(value.postalCode ? { postalCode: value.postalCode } : {}),
  }));

export const checkoutRequestSchema = z.object({
  shippingAddress: shippingAddressSchema,
});

/**
 * Session creation accepts an optional marker so a lost or corrupt local value
 * does not block checkout. The route deliberately leaves it unparsed; the
 * server verifies its structure and signature before using it, and discards it
 * entirely if it is not a genuine server-issued envelope.
 */
export const checkoutSessionRequestSchema = z.object({
  shippingAddress: shippingAddressSchema,
  marker: z.unknown().optional(),
});

export type CheckoutRequestInput = z.input<typeof checkoutRequestSchema>;
export type CheckoutSessionRequestInput = z.input<
  typeof checkoutSessionRequestSchema
>;
export type ShippingAddressInput = z.output<typeof shippingAddressSchema>;

/**
 * Bounded v2 marker schema submitted for server-side confirmation. This is the
 * structural gate only; the envelope HMAC is the integrity check.
 */
export const checkoutAttemptSchema = z.strictObject({
  startedAt: z.string().min(1).max(64),
  clock: z.enum(["upstream", "app"]),
  fingerprint: z
    .string()
    .min(1)
    .max(CHECKOUT_MAX_FINGERPRINT_LENGTH),
  itemCount: z
    .number()
    .int()
    .positive()
    .max(CHECKOUT_MAX_ITEM_COUNT),
  subtotal: z.number().finite().nonnegative().max(CHECKOUT_MAX_SUBTOTAL),
  issuedAt: z.number().int().positive(),
});

export const checkoutMarkerSchema = z.strictObject({
  version: z.literal(2),
  createdAt: z.number().int().positive(),
  sequence: z.number().int().positive().max(CHECKOUT_MAX_SEQUENCE),
  attempts: z
    .array(checkoutAttemptSchema)
    .min(1)
    .max(CHECKOUT_MAX_ATTEMPTS),
  signature: z.string().regex(/^[a-f0-9]{64}$/i),
});

export const checkoutConfirmationRequestSchema = z.strictObject({
  marker: checkoutMarkerSchema.optional(),
});

export type CheckoutMarkerInput = z.infer<typeof checkoutMarkerSchema>;

/** Form schema. Empty optional fields stay as strings for React Hook Form. */
export const checkoutAddressFormSchema = z.object({
  name: z
    .string()
    .trim()
    .max(60, "Use 60 characters or fewer."),
  details: z
    .string()
    .trim()
    .min(5, "Enter a street address.")
    .max(200, "Use 200 characters or fewer."),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9\s-]{7,18}$/, "Enter a valid phone number."),
  city: z
    .string()
    .trim()
    .min(2, "Enter a city.")
    .max(60, "Use 60 characters or fewer."),
  postalCode: z
    .string()
    .trim()
    .max(20, "Use 20 characters or fewer."),
});

export type CheckoutAddressFormValues = z.infer<
  typeof checkoutAddressFormSchema
>;
