import { Logo } from "@core/ui/logo";
import { PublicPage } from "@features/app-shell";
import { ForgotForm } from "./forgot-form";
import { LangSwitch } from "./lang-switch";
import { getLang } from "@core/i18n/server";
import { makeT } from "@core/i18n";

export async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { expired } = await searchParams;
  const lang = await getLang();
  const t = makeT(lang);
  return (
    <PublicPage className="mx-auto max-w-md px-4 py-10 grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2"><Logo /><LangSwitch lang={lang} /></div>
      <h1>{t("auth.resetTitle")}</h1>
      {expired && <p role="alert" className="error-box">{t("auth.resetExpired")}</p>}
      <ForgotForm />
      <p className="text-muted"><a href="/sign-in">{t("auth.back")}</a></p>
    </PublicPage>
  );
}
