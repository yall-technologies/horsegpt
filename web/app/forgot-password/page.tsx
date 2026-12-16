import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { PublicPage } from "@/components/public-page";
import { ForgotForm } from "./form";

export const metadata: Metadata = { title: "Reset your password" };

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { expired } = await searchParams;
  return (
    <PublicPage className="mx-auto max-w-md px-4 py-10 grid gap-6">
      <Logo />
      <h1>Reset your password</h1>
      {expired && <p role="alert" className="error-box">That reset link has expired or was already used. Ask for a new one below.</p>}
      <ForgotForm />
      <p className="text-muted"><a href="/sign-in">Back to sign in</a></p>
    </PublicPage>
  );
}
