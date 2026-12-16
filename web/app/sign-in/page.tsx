import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { SignInForm } from "./form";
import { PublicPage } from "@/components/public-page";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <PublicPage className="mx-auto max-w-md px-4 py-10 grid gap-6">
      <Logo />
      <h1>Sign in</h1>
      <SignInForm next={next ?? "/chat"} />
      <p className="text-muted">
        <a className="tap-link" href="/forgot-password">Forgot your password?</a> We&rsquo;ll email you a link to set a new one. Still stuck? Write to <a className="tap-link" href="mailto:support@horsegpt.com">support@horsegpt.com</a>.
      </p>
    </PublicPage>
  );
}
