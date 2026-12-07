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
import { loginSchema, type LoginInput } from "@/lib/validation/auth";

interface LoginFormProps {
  next?: string;
}

export function LoginForm({ next }: LoginFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);

    try {
      await apiFetch<{ user: SessionUser }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(values),
      });

      // Never let a previous account's cart/wishlist cache flash for the next
      // user after an authentication transition.
      queryClient.clear();
      const target = safeNextPath(next);
      router.replace(target);
      router.refresh();
    } catch (error) {
      applyApiError(error, ["email", "password"], setError, setFormError);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={isSubmitting}>
      {formError ? <FormAlert className="mb-5">{formError}</FormAlert> : null}

      <div className="space-y-5">
        <FormField id="email" label="Email address" error={errors.email?.message}>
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
          id="password"
          label="Password"
          error={errors.password?.message}
        >
          <PasswordInput
            id="password"
            autoComplete="current-password"
            placeholder="Your password"
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={errors.password ? "password-error" : undefined}
            {...register("password")}
          />
        </FormField>
      </div>

      <div className="mt-2 flex justify-end">
        <Link
          href="/forgot-password"
          className="text-xs font-semibold text-forest underline-offset-4 hover:underline"
        >
          Forgot your password?
        </Link>
      </div>

      <Button
        type="submit"
        disabled={isSubmitting}
        className="mt-5 h-11 w-full rounded-full px-5"
      >
        {isSubmitting ? (
          <>
            <Loader2 aria-hidden className="size-4 animate-spin" />
            Signing in…
          </>
        ) : (
          <>
            Sign in
            <ArrowRight aria-hidden className="size-4" />
          </>
        )}
      </Button>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to FreshCart?{" "}
        <Link
          href={next ? `/register?next=${encodeURIComponent(safeNextPath(next))}` : "/register"}
          className="font-semibold text-forest underline-offset-4 hover:underline"
        >
          Create an account
        </Link>
      </p>
    </form>
  );
}
