"use client";

import { useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, Loader2, ShieldCheck } from "lucide-react";
import { useForm } from "react-hook-form";

import { FormAlert } from "@/components/auth/form-alert";
import { FormField } from "@/components/auth/form-field";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api/browser-client";
import { applyApiError } from "@/lib/forms/apply-api-error";
import {
  resetPasswordFormSchema,
  verifyResetCodeSchema,
  type ResetPasswordFormInput,
  type VerifyResetCodeInput,
} from "@/lib/validation/auth";

interface ResetPasswordFormProps {
  initialEmail?: string;
}

export function ResetPasswordForm({ initialEmail = "" }: ResetPasswordFormProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [stepMessage, setStepMessage] = useState<string | null>(null);

  const codeForm = useForm<VerifyResetCodeInput>({
    resolver: zodResolver(verifyResetCodeSchema),
    defaultValues: { resetCode: "" },
  });

  const passwordForm = useForm<ResetPasswordFormInput>({
    resolver: zodResolver(resetPasswordFormSchema),
    defaultValues: {
      email: initialEmail,
      newPassword: "",
      confirmPassword: "",
    },
  });

  const onVerifyCode = codeForm.handleSubmit(async (values) => {
    setFormError(null);

    try {
      await apiFetch<{ message: string }>("/api/auth/verify-reset-code", {
        method: "POST",
        body: JSON.stringify(values),
      });

      setStepMessage("Code verified. Choose a new password below.");
      setStep(2);
    } catch (error) {
      applyApiError(
        error,
        ["resetCode"],
        codeForm.setError,
        setFormError,
      );
    }
  });

  const onResetPassword = passwordForm.handleSubmit(async (values) => {
    setFormError(null);

    try {
      await apiFetch<{ message: string }>("/api/auth/reset-password", {
        method: "PUT",
        body: JSON.stringify({
          email: values.email,
          newPassword: values.newPassword,
        }),
      });

      setDone(true);
    } catch (error) {
      applyApiError(
        error,
        ["email", "newPassword", "confirmPassword"],
        passwordForm.setError,
        setFormError,
      );
    }
  });

  if (done) {
    return (
      <div>
        <span className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-forest">
          <ShieldCheck aria-hidden className="size-5" />
        </span>
        <h2 className="mt-4 font-heading text-xl font-semibold text-forest">
          Password updated
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Sign in with your new password to continue. Any previous session on
          this device has been signed out.
        </p>
        <Button asChild className="mt-6 h-11 w-full rounded-full">
          <Link href="/login">
            Sign in
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </Button>
      </div>
    );
  }

  if (step === 1) {
    return (
      <div>
        <ol
          aria-label="Reset progress"
          className="mb-6 flex items-center gap-2 text-xs font-semibold text-muted-foreground"
        >
          <li className="flex items-center gap-2 text-forest">
            <span className="grid size-6 place-items-center rounded-full bg-primary text-primary-foreground">
              1
            </span>
            Verify code
          </li>
          <span aria-hidden className="h-px flex-1 bg-border" />
          <li className="flex items-center gap-2">
            <span className="grid size-6 place-items-center rounded-full border border-border">
              2
            </span>
            New password
          </li>
        </ol>

        {stepMessage ? (
          <FormAlert variant="success" className="mb-5">
            {stepMessage}
          </FormAlert>
        ) : null}
        {formError ? <FormAlert className="mb-5">{formError}</FormAlert> : null}

        <form onSubmit={onVerifyCode} noValidate aria-busy={codeForm.formState.isSubmitting}>
          <FormField
            id="resetCode"
            label="Reset code"
            error={codeForm.formState.errors.resetCode?.message}
            hint="Enter the code sent to your email."
          >
            <Input
              id="resetCode"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123456"
              className="h-11 rounded-xl px-3 tracking-[0.3em]"
              aria-invalid={
                codeForm.formState.errors.resetCode ? true : undefined
              }
              aria-describedby={
                codeForm.formState.errors.resetCode
                  ? "resetCode-error"
                  : "resetCode-hint"
              }
              {...codeForm.register("resetCode")}
            />
          </FormField>

          <Button
            type="submit"
            disabled={codeForm.formState.isSubmitting}
            className="mt-6 h-11 w-full rounded-full px-5"
          >
            {codeForm.formState.isSubmitting ? (
              <>
                <Loader2 aria-hidden className="size-4 animate-spin" />
                Verifying…
              </>
            ) : (
              <>
                Verify code
                <ArrowRight aria-hidden className="size-4" />
              </>
            )}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Need a new code?{" "}
          <Link
            href="/forgot-password"
            className="font-semibold text-forest underline-offset-4 hover:underline"
          >
            Request another
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div>
      <ol
        aria-label="Reset progress"
        className="mb-6 flex items-center gap-2 text-xs font-semibold text-muted-foreground"
      >
        <li className="flex items-center gap-2">
          <span className="grid size-6 place-items-center rounded-full bg-primary/10 text-forest">
            <ShieldCheck aria-hidden className="size-3.5" />
          </span>
          Code verified
        </li>
        <span aria-hidden className="h-px flex-1 bg-border" />
        <li className="flex items-center gap-2 text-forest">
          <span className="grid size-6 place-items-center rounded-full bg-primary text-primary-foreground">
            2
          </span>
          New password
        </li>
      </ol>

      {stepMessage ? (
        <FormAlert variant="success" className="mb-5">
          {stepMessage}
        </FormAlert>
      ) : null}
      {formError ? <FormAlert className="mb-5">{formError}</FormAlert> : null}

      <form onSubmit={onResetPassword} noValidate aria-busy={passwordForm.formState.isSubmitting}>
        <div className="space-y-5">
          <FormField
            id="email"
            label="Email address"
            error={passwordForm.formState.errors.email?.message}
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
              aria-invalid={
                passwordForm.formState.errors.email ? true : undefined
              }
              aria-describedby={
                passwordForm.formState.errors.email ? "email-error" : undefined
              }
              {...passwordForm.register("email")}
            />
          </FormField>

          <FormField
            id="newPassword"
            label="New password"
            error={passwordForm.formState.errors.newPassword?.message}
            hint="Use 8–72 characters with uppercase, lowercase, a number, and a special character."
          >
            <PasswordInput
              id="newPassword"
              autoComplete="new-password"
              placeholder="Choose a new password"
              aria-invalid={
                passwordForm.formState.errors.newPassword ? true : undefined
              }
              aria-describedby={
                passwordForm.formState.errors.newPassword
                  ? "newPassword-error"
                  : "newPassword-hint"
              }
              {...passwordForm.register("newPassword")}
            />
          </FormField>

          <FormField
            id="confirmPassword"
            label="Confirm new password"
            error={passwordForm.formState.errors.confirmPassword?.message}
          >
            <PasswordInput
              id="confirmPassword"
              autoComplete="new-password"
              placeholder="Repeat the new password"
              aria-invalid={
                passwordForm.formState.errors.confirmPassword ? true : undefined
              }
              aria-describedby={
                passwordForm.formState.errors.confirmPassword
                  ? "confirmPassword-error"
                  : undefined
              }
              {...passwordForm.register("confirmPassword")}
            />
          </FormField>
        </div>

        <Button
          type="submit"
          disabled={passwordForm.formState.isSubmitting}
          className="mt-6 h-11 w-full rounded-full px-5"
        >
          {passwordForm.formState.isSubmitting ? (
            <>
              <Loader2 aria-hidden className="size-4 animate-spin" />
              Updating password…
            </>
          ) : (
            <>
              Update password
              <ArrowRight aria-hidden className="size-4" />
            </>
          )}
        </Button>

        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setFormError(null);
            setStepMessage(null);
            setStep(1);
          }}
          className="mt-2 h-10 w-full rounded-full"
        >
          <ArrowLeft aria-hidden className="size-4" />
          Use a different code
        </Button>
      </form>
    </div>
  );
}
