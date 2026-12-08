import { z } from "zod";

const email = z.email("Enter a valid email address.").transform((value) =>
  value.trim().toLowerCase(),
);

const password = z
  .string()
  // These boundaries are the agreed contract for every password-changing flow.
  .min(8, "Use at least 8 characters.")
  .max(72, "Use 72 characters or fewer.")
  .regex(/[A-Z]/, "Include at least one uppercase letter.")
  .regex(/[a-z]/, "Include at least one lowercase letter.")
  .regex(/[0-9]/, "Include at least one number.")
  // Whitespace alone is not a special character.
  .regex(/[^A-Za-z0-9\s]/, "Include at least one special character.");

// Profile numbers may retain an international/formatting variant saved before
// registration became strict, so this stays permissive for profile updates.
const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9\s-]{7,18}$/, "Enter a valid phone number.");

// Registration accepts exactly the eleven digits the signup contract requires.
// Deliberately no trim: spaces are rejected rather than silently normalised.
const registrationPhone = z
  .string()
  .regex(/^\d{11}$/, "Enter an 11-digit phone number.");

// Profile fields are optional so a user can update just one of them. An empty
// string means "leave unchanged" (there is deliberately no clear-field action),
// so it is normalised to `undefined` before the request is serialised.
const optionalEmail = z
  .union([z.literal(""), email])
  .transform((value) => (value === "" ? undefined : value));

const optionalPhone = z
  .union([z.literal(""), phone])
  .transform((value) => (value === "" ? undefined : value));

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Enter your full name.")
      .max(60, "Use 60 characters or fewer."),
    email,
    password,
    rePassword: z.string(),
    phone: registrationPhone,
  })
  .refine((values) => values.password === values.rePassword, {
    path: ["rePassword"],
    message: "Passwords do not match.",
  });

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password."),
});

export const forgotPasswordSchema = z.object({ email });

export const verifyResetCodeSchema = z.object({
  resetCode: z
    .string()
    .trim()
    .regex(/^\d{4,8}$/, "Enter the code from your email."),
});

export const resetPasswordSchema = z.object({
  email,
  newPassword: password,
});

export const resetPasswordFormSchema = resetPasswordSchema
  .extend({ confirmPassword: z.string() })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const profileFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Enter your full name.")
    .max(60, "Use 60 characters or fewer."),
  email: optionalEmail,
  phone: optionalPhone,
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    password,
    rePassword: z.string(),
  })
  .refine((values) => values.password === values.rePassword, {
    path: ["rePassword"],
    message: "Passwords do not match.",
  });

export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Enter your full name.")
      .max(60, "Use 60 characters or fewer.")
      .optional(),
    email: email.optional(),
    phone: phone.optional(),
  })
  .refine(
    (values) =>
      values.name !== undefined ||
      values.email !== undefined ||
      values.phone !== undefined,
    {
      path: ["form"],
      message: "Provide at least one field to update.",
    },
  );

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type VerifyResetCodeInput = z.infer<typeof verifyResetCodeSchema>;
export type ResetPasswordFormInput = z.infer<typeof resetPasswordFormSchema>;
export type ProfileFormInput = z.infer<typeof profileFormSchema>;
export type ProfileFormValues = z.input<typeof profileFormSchema>;
