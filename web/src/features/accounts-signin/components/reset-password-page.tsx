import { Logo } from "@/components/logo";
import { PublicPage } from "@/components/public-page";
import { ResetForm } from "./reset-form";
import { getT } from "@/lib/i18n/server";

export async function ResetPasswordPage() {
  const t = await getT();
  return (
    <PublicPage className="mx-auto max-w-md px-4 py-10 grid gap-6">
      <Logo />
      <h1>{t("auth.newTitle")}</h1>
      <ResetForm />
    </PublicPage>
  );
}
