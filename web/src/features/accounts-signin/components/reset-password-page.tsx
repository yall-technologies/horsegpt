import { Logo } from "@core/ui/logo";
import { PublicPage } from "@features/app-shell";
import { ResetForm } from "./reset-form";
import { getT } from "@core/i18n/server";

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
