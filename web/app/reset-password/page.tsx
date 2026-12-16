import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { PublicPage } from "@/components/public-page";
import { ResetForm } from "./form";
import { getT } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "Set a new password" };

export default async function ResetPasswordPage() {
  const t = await getT();
  return (
    <PublicPage className="mx-auto max-w-md px-4 py-10 grid gap-6">
      <Logo />
      <h1>{t("auth.newTitle")}</h1>
      <ResetForm />
    </PublicPage>
  );
}
