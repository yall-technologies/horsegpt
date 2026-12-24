import Link from "next/link";
import { Logo } from "@core/ui/logo";
import { SignInForm } from "./sign-in-form";
import { PhoneSignInForm } from "./phone-sign-in-form";
import { PublicPage } from "@features/app-shell";
import { OAuthButtons } from "./oauth-buttons";
import { enabledProviders } from "../domain/providers";
import { nextForHost } from "../domain/safe-next";
import { requestHost } from "@core/supabase/cookie-options";
import { headers } from "next/headers";
import { LangSwitch } from "./lang-switch";
import { getLang } from "@core/i18n/server";
import { makeT } from "@core/i18n";
import { phoneCountries } from "@core/phone/live";
import { phoneSignInOn } from "../actions/phone-sign-in-on";

const OAUTH_MESSAGES: Record<string, string> = {
  not_invited: "That Google or Apple account isn\u2019t on HorseGPT yet. HorseGPT is invite-only: open your invite link and use the email it was sent to. Already a member? Sign in with your email and password, or with the Google or Apple account that uses your HorseGPT email.",
  cancelled: "Sign-in was cancelled. Try again when you\u2019re ready.",
  failed: "That sign-in didn\u2019t go through. Try again, or use your email and password.",
};

// With the Admin switch phone_signin on, the cell number is the main way in and email is one link away; otherwise email only (as before).
export async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; method?: string; oauth?: string }> }) {
  const { next, method, oauth } = await searchParams;
  const to = nextForHost(requestHost((await headers()).get("host")), next);
  const lang = await getLang();
  const t = makeT(lang);
  const phoneOn = await phoneSignInOn();
  const phone = phoneOn && method !== "email";
  const switchHref = (m: "email" | "phone") => `/sign-in?${new URLSearchParams({ ...(next ? { next: to } : {}), ...(m === "email" ? { method: "email" } : {}) })}`;
  return (
    <PublicPage className="mx-auto max-w-md px-4 py-10 grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2"><Logo /><LangSwitch lang={lang} /></div>
      <h1>{t("auth.signIn")}</h1>
      {oauth && OAUTH_MESSAGES[oauth] && <p role="alert" className="error-box">{OAUTH_MESSAGES[oauth]}</p>}
      {phone ? (
        <>
          <PhoneSignInForm next={to} countries={await phoneCountries()} />
          <p><Link href={switchHref("email")} className="inline-flex min-h-12 items-center font-semibold">Use email instead</Link></p>
          <OAuthButtons providers={enabledProviders()} next={to} />
          <p className="text-muted">No account yet? HorseGPT is invite-only: use the link in your invite. Stuck? Write to <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>.</p>
        </>
      ) : (
        <>
          <SignInForm next={to} />
          {phoneOn && (
            <p><Link href={switchHref("phone")} className="inline-flex min-h-12 items-center font-semibold">Use your cell number instead</Link></p>
          )}
          <OAuthButtons providers={enabledProviders()} next={to} />
          <p className="text-muted">
            <a className="tap-link" href="/forgot-password">{t("auth.forgot")}</a> {t("auth.forgotAfter")} <a className="tap-link" href="mailto:support@horsegpt.com">support@horsegpt.com</a>.
          </p>
        </>
      )}
      <p><Link href="/invite-only" className="inline-flex min-h-12 items-center font-semibold">No invite yet? Join the waitlist</Link></p>
    </PublicPage>
  );
}
