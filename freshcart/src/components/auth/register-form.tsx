"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";

import { FormAlert } from "@/components/auth/form-alert";
import { FormField } from "@/components/auth/form-field";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api/browser-client";
import { safeNextPath } from "@/lib/auth/redirects";
import { applyApiError } from "@/lib/forms/apply-api-error";
import type { SessionUser } from "@/types/api";
import { registerSchema, type RegisterInput } from "@/lib/validation/auth";

const fields = ["name", "email", "phone", "password", "rePassword"] as const;

interface RegisterFormProps {
  next?: string;
}

export function RegisterForm({ next }: RegisterFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      password: "",
      rePassword: "",
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);

    try {
      await apiFetch<{ user: SessionUser }>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(values),
      });

      queryClient.clear();
      const target = safeNextPath(next);
      router.replace(target);
      router.refresh();
    } catch (error) {
      applyApiError(error, fields, setError, setFormError);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={isSubmitting}>
      {formError ? <FormAlert className="mb-5">{formError}</FormAlert> : null}

      <div className="space-y-5">
        <FormField id="name" label="Full name" error={errors.name?.message}>
          <Input
            id="name"
            autoComplete="name"
            placeholder="Your name"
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
        >
          <Input
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="you@example.com"
            className="h-11 rounded-xl px-3"
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? "email-error" : undefined}
            {...register("email")}
          />
        </FormField>

        <FormField
          id="phone"
          label="Phone number"
          error={errors.phone?.message}
          hint="Enter exactly 11 digits."
        >
          <Input
            id="phone"
            type="tel"
            autoComplete="tel"
            inputMode="numeric"
            placeholder="01012345678"
            className="h-11 rounded-xl px-3"
            aria-invalid={errors.phone ? true : undefined}
            aria-describedby={errors.phone ? "phone-error" : "phone-hint"}
            {...register("phone")}
          />
        </FormField>

        <FormField
          id="password"
          label="Password"
          error={errors.password?.message}
          hint="Use 8–72 characters with uppercase, lowercase, a number, and a special character."
        >
          <PasswordInput
            id="password"
            autoComplete="new-password"
            placeholder="Create a password"
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={
              errors.password
                ? "password-error"
                : "password-hint"
            }
            {...register("password")}
          />
        </FormField>

        <FormField
          id="rePassword"
          label="Confirm password"
          error={errors.rePassword?.message}
        >
          <PasswordInput
            id="rePassword"
            autoComplete="new-password"
            placeholder="Repeat your password"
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
        className="mt-6 h-11 w-full rounded-full px-5"
      >
        {isSubmitting ? (
          <>
            <Loader2 aria-hidden className="size-4 animate-spin" />
            Creating account…
          </>
        ) : (
          <>
            Create account
            <ArrowRight aria-hidden className="size-4" />
          </>
        )}
      </Button>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link
          href={next ? `/login?next=${encodeURIComponent(safeNextPath(next))}` : "/login"}
          className="font-semibold text-forest underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </form>
  );
}
