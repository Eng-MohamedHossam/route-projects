"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Loader2, MailCheck } from "lucide-react";
import { useForm } from "react-hook-form";

import { FormAlert } from "@/components/auth/form-alert";
import { FormField } from "@/components/auth/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api/browser-client";
import { applyApiError } from "@/lib/forms/apply-api-error";
import {
  forgotPasswordSchema,
  type ForgotPasswordInput,
} from "@/lib/validation/auth";

export function ForgotPasswordForm() {
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ message: string; email: string } | null>(
    null,
  );
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);

    try {
      const result = await apiFetch<{ message: string }>(
        "/api/auth/forgot-password",
        {
          method: "POST",
          body: JSON.stringify(values),
        },
      );

      setSent({ message: result.message, email: values.email });
    } catch (error) {
      applyApiError(error, ["email"], setError, setFormError);
    }
  });

  if (sent) {
    return (
      <div>
        <span className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-forest">
          <MailCheck aria-hidden className="size-5" />
        </span>
        <h2 className="mt-4 font-heading text-xl font-semibold text-forest">
          Check your inbox
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {sent.message}
        </p>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          The code is time-limited. If it has expired, request a new one.
        </p>

        <div className="mt-6 flex flex-col gap-3">
          <Button asChild className="h-11 rounded-full">
            <Link
              href={`/reset-password?email=${encodeURIComponent(sent.email)}`}
            >
              Enter your reset code
              <ArrowRight aria-hidden className="size-4" />
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-11 rounded-full">
            <Link href="/login">Back to sign in</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={isSubmitting}>
      {formError ? <FormAlert className="mb-5">{formError}</FormAlert> : null}

      <FormField
        id="email"
        label="Email address"
        error={errors.email?.message}
        hint="We'll send a reset code if an account exists for this address."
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
          aria-describedby={errors.email ? "email-error" : "email-hint"}
          {...register("email")}
        />
      </FormField>

      <Button
        type="submit"
        disabled={isSubmitting}
        className="mt-6 h-11 w-full rounded-full px-5"
      >
        {isSubmitting ? (
          <>
            <Loader2 aria-hidden className="size-4 animate-spin" />
            Sending…
          </>
        ) : (
          <>
            Send reset code
            <ArrowRight aria-hidden className="size-4" />
          </>
        )}
      </Button>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Remembered it?{" "}
        <Link
          href="/login"
          className="font-semibold text-forest underline-offset-4 hover:underline"
        >
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
