import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { PublicPage } from "@/components/public-page";
import { InstallButton } from "@/components/install-button";
import { getT } from "@/lib/i18n/server";
import type { Key } from "@/lib/i18n";

export const metadata: Metadata = { title: "Install on your phone" };

function Steps({ title, keys, t }: { title: string; keys: Key[]; t: (k: Key) => string }) {
  return (
    <section className="panel grid gap-2 p-4" aria-label={title}>
      <h2>{title}</h2>
      <ol className="grid list-decimal gap-1.5 pl-6">
        {keys.map((k) => <li key={k}>{t(k)}</li>)}
      </ol>
    </section>
  );
}

// Plain steps to put HorseGPT on the home screen. Anyone can open it (linked from the help center and the account menu).
export default async function InstallPage() {
  const t = await getT();
  return (
    <PublicPage className="mx-auto max-w-2xl px-4 py-10 grid gap-6">
      <Logo />
      <div className="grid gap-3">
        <h1>{t("install.title")}</h1>
        <p>{t("install.intro")}</p>
        <InstallButton />
      </div>
      <Steps t={t} title={t("install.iphone")} keys={["install.iphone1", "install.iphone2", "install.iphone3", "install.iphone4"]} />
      <Steps t={t} title={t("install.android")} keys={["install.android1", "install.android2", "install.android3", "install.android4"]} />
      <Steps t={t} title={t("install.laptop")} keys={["install.laptop1"]} />
      <section className="grid gap-2">
        <h2>{t("install.offline")}</h2>
        <p>{t("install.offlineBody")}</p>
      </section>
      <section className="grid gap-2">
        <h2>{t("install.watch")}</h2>
        <p>{t("install.watchBody")}</p>
      </section>
      <p><Link href="/help">{t("install.help")}</Link></p>
    </PublicPage>
  );
}
