import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { SignInForm } from "./form";
import { PhoneSignInForm } from "./phone-form";
import { PublicPage } from "@/components/public-page";
import { safeNext } from "@/lib/auth/safe-next";

export const metadata: Metadata = { title: "Sign in" };

// With PHONE_SIGNIN=1 the cell number is the main way in and email is one link away; otherwise email only (as before).
export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; method?: string }> }) {
  const { next, method } = await searchParams;
  const to = safeNext(next);
  const phone = process.env.PHONE_SIGNIN === "1" && method !== "email";
  const switchHref = (m: "email" | "phone") => `/sign-in?${new URLSearchParams({ ...(next ? { next: to } : {}), ...(m === "email" ? { method: "email" } : {}) })}`;
  return (
    <PublicPage className="mx-auto max-w-md px-4 py-10 grid gap-6">
      <Logo />
      <h1>Sign in</h1>
      {phone ? (
        <>
          <PhoneSignInForm next={to} />
          <p><Link href={switchHref("email")} className="inline-flex min-h-12 items-center font-semibold">Use email instead</Link></p>
          <p className="text-muted">No account yet? HorseGPT is invite-only: use the link in your invite. Stuck? Write to <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>.</p>
        </>
      ) : (
        <>
          <SignInForm next={to} />
          {process.env.PHONE_SIGNIN === "1" && (
            <p><Link href={switchHref("phone")} className="inline-flex min-h-12 items-center font-semibold">Use your cell number instead</Link></p>
          )}
          <p className="text-muted">
            <a href="/forgot-password">Forgot your password?</a> We&rsquo;ll email you a link to set a new one. Still stuck? Write to <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>.
          </p>
        </>
      )}
    </PublicPage>
  );
}
