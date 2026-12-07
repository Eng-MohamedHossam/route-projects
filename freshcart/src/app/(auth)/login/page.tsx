import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";
import { getSession } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/redirects";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your FreshCart account.",
};

interface LoginPageProps {
  searchParams: Promise<{ next?: string | string[] }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const session = await getSession();

  if (session) redirect(next);

  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Sign in to FreshCart"
      description="Pick up where you left off. Your account keeps your details and session in one place."
    >
      <LoginForm next={next} />
    </AuthShell>
  );
}
