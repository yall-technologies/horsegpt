import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { SignInForm } from "./form";
import { PublicPage } from "@/components/public-page";
import { OAuthButtons } from "@/components/oauth-buttons";
import { enabledProviders } from "@/lib/auth/providers";
import { safeNext } from "@/lib/auth/safe-next";

const OAUTH_MESSAGES: Record<string, string> = {
  not_invited: "That Google or Apple account isn\u2019t on HorseGPT yet. HorseGPT is invite-only: open your invite link and use the email it was sent to. Already a member? Sign in with your email and password, or with the Google or Apple account that uses your HorseGPT email.",
  cancelled: "Sign-in was cancelled. Try again when you\u2019re ready.",
  failed: "That sign-in didn\u2019t go through. Try again, or use your email and password.",
};

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; oauth?: string }> }) {
  const { next, oauth } = await searchParams;
  const after = safeNext(next, "/chat");
  return (
    <PublicPage className="mx-auto max-w-md px-4 py-10 grid gap-6">
      <Logo />
      <h1>Sign in</h1>
      {oauth && OAUTH_MESSAGES[oauth] && <p role="alert" className="error-box">{OAUTH_MESSAGES[oauth]}</p>}
      <SignInForm next={next ?? "/chat"} />
      <OAuthButtons providers={enabledProviders()} next={after} />
      <p className="text-muted">
        <a href="/forgot-password">Forgot your password?</a> We&rsquo;ll email you a link to set a new one. Still stuck? Write to <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>.
      </p>
    </PublicPage>
  );
}
