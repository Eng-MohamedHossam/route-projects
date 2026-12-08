"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { useRouter } from "next/navigation";

import { FormAlert } from "@/components/auth/form-alert";
import { FormField } from "@/components/auth/form-field";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/browser-client";
import { applyApiError } from "@/lib/forms/apply-api-error";
import {
  changePasswordSchema,
  type ChangePasswordInput,
} from "@/lib/validation/auth";

const fields = ["currentPassword", "password", "rePassword"] as const;

export function ChangePasswordForm() {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      password: "",
      rePassword: "",
    },
  });

  // The BFF replaces the HttpOnly session cookie with the token issued after
  // the change, so refreshing the route is enough to pick up the new session.
  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setSuccess(null);

    try {
      await apiFetch("/api/auth/change-password", {
        method: "PUT",
        body: JSON.stringify(values),
      });

      reset();
      setSuccess(
        "Password updated. Your session was refreshed with the new credentials.",
      );
      router.refresh();
    } catch (error) {
      applyApiError(error, fields, setError, setFormError);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={isSubmitting}>
      {success ? (
        <FormAlert variant="success" className="mb-5">
          {success}
        </FormAlert>
      ) : null}
      {formError ? <FormAlert className="mb-5">{formError}</FormAlert> : null}

      <div className="space-y-5">
        <FormField
          id="currentPassword"
          label="Current password"
          error={errors.currentPassword?.message}
        >
          <PasswordInput
            id="currentPassword"
            autoComplete="current-password"
            placeholder="Your current password"
            aria-invalid={errors.currentPassword ? true : undefined}
            aria-describedby={
              errors.currentPassword ? "currentPassword-error" : undefined
            }
            {...register("currentPassword")}
          />
        </FormField>

        <FormField
          id="password"
          label="New password"
          error={errors.password?.message}
          hint="Use 8–72 characters with uppercase, lowercase, a number, and a special character."
        >
          <PasswordInput
            id="password"
            autoComplete="new-password"
            placeholder="Choose a new password"
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={
              errors.password ? "password-error" : "password-hint"
            }
            {...register("password")}
          />
        </FormField>

        <FormField
          id="rePassword"
          label="Confirm new password"
          error={errors.rePassword?.message}
        >
          <PasswordInput
            id="rePassword"
            autoComplete="new-password"
            placeholder="Repeat the new password"
            aria-invalid={errors.rePassword ? true : undefined}
            aria-describedby={
              errors.rePassword ? "rePassword-error" : undefined
            }
            {...register("rePassword")}
          />
        </FormField>
      </div>

      <Button
        type="submit"
        disabled={isSubmitting}
        className="mt-6 h-11 rounded-full px-5"
      >
        {isSubmitting ? (
          <>
            <Loader2 aria-hidden className="size-4 animate-spin" />
            Updating…
          </>
        ) : (
          <>
            <KeyRound aria-hidden className="size-4" />
            Update password
          </>
        )}
      </Button>
    </form>
  );
}
