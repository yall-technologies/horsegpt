import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { SignInForm } from "./form";
import { PublicPage } from "@/components/public-page";
import { LangSwitch } from "@/components/prefs/lang-switch";
import { getLang } from "@/lib/i18n/server";
import { makeT } from "@/lib/i18n";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const lang = await getLang();
  const t = makeT(lang);
  return (
    <PublicPage className="mx-auto max-w-md px-4 py-10 grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2"><Logo /><LangSwitch lang={lang} /></div>
      <h1>{t("auth.signIn")}</h1>
      <SignInForm next={next ?? "/chat"} />
      <p className="text-muted">
        <a href="/forgot-password">{t("auth.forgot")}</a> {t("auth.forgotAfter")} <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>.
      </p>
    </PublicPage>
  );
}
