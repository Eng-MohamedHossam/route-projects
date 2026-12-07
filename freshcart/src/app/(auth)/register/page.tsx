import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthShell } from "@/components/auth/auth-shell";
import { RegisterForm } from "@/components/auth/register-form";
import { getSession } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/redirects";

export const metadata: Metadata = {
  title: "Create an account",
  description: "Create a FreshCart account to keep your details in one place.",
};

interface RegisterPageProps {
  searchParams: Promise<{ next?: string | string[] }>;
}

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const session = await getSession();

  if (session) redirect(next);

  return (
    <AuthShell
      eyebrow="Join FreshCart"
      title="Create your account"
      description="A few details and you're in. No marketing noise, just a secure account for your everyday essentials."
    >
      <RegisterForm next={next} />
    </AuthShell>
  );
}
