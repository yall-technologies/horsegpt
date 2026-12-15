import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { SignInForm } from "./form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <main id="main" className="mx-auto max-w-md px-4 py-10 grid gap-6">
      <Logo />
      <h1>Sign in</h1>
      <SignInForm next={next ?? "/chat"} />
      <p className="text-muted">
        Forgot your password? Ask the member who invited you to contact the HorseGPT admin. Password reset by email comes in the next update.
      </p>
    </main>
  );
}
