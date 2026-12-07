"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
import { useForm } from "react-hook-form";
import { useRouter } from "next/navigation";

import { FormAlert } from "@/components/auth/form-alert";
import { FormField } from "@/components/auth/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api/browser-client";
import { applyApiError } from "@/lib/forms/apply-api-error";
import type { SessionUser } from "@/types/api";
import {
  profileFormSchema,
  type ProfileFormInput,
  type ProfileFormValues,
} from "@/lib/validation/auth";

const fields = ["name", "email", "phone"] as const;

interface ProfileFormProps {
  user: SessionUser;
}

export function ProfileForm({ user }: ProfileFormProps) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues, unknown, ProfileFormInput>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      name: user.name,
      email: user.email ?? "",
      phone: user.phone ?? "",
    },
  });

  // This component talks only to the BFF. The session JWT stays in an HttpOnly
  // cookie, and the server decides whether the email is safe to send upstream.
  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setSuccess(null);

    try {
      const result = await apiFetch<{ user: SessionUser }>("/api/account", {
        method: "PUT",
        body: JSON.stringify(values),
      });

      reset({
        name: result.user.name,
        email: result.user.email ?? "",
        phone: result.user.phone ?? "",
      });
      setSuccess("Your account details were updated.");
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
        <FormField id="name" label="Full name" error={errors.name?.message}>
          <Input
            id="name"
            autoComplete="name"
            className="h-11 rounded-xl px-3"
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? "name-error" : undefined}
            {...register("name")}
          />
        </FormField>

        <FormField
          id="email"
          label="Email address"
          error={errors.email?.message}
          hint="Leave this unchanged unless you want to update it."
        >
          <Input
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            className="h-11 rounded-xl px-3"
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? "email-error" : "email-hint"}
            {...register("email")}
          />
        </FormField>

        <FormField
          id="phone"
          label="Phone number"
          error={errors.phone?.message}
          hint="Used for delivery updates when the API provides it."
        >
          <Input
            id="phone"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            className="h-11 rounded-xl px-3"
            aria-invalid={errors.phone ? true : undefined}
            aria-describedby={errors.phone ? "phone-error" : "phone-hint"}
            {...register("phone")}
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
            Saving…
          </>
        ) : (
          <>
            <Save aria-hidden className="size-4" />
            Save changes
          </>
        )}
      </Button>
    </form>
  );
}
