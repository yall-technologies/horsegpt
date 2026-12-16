import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { PublicPage } from "@/components/public-page";
import { LEGAL_GROUPS, LEGAL_PAGES, LEGAL_UPDATED } from "@/lib/legal";

export const metadata: Metadata = { title: "Legal" };
export const dynamic = "force-static";

export default function LegalIndex() {
  return (
    <PublicPage className="mx-auto max-w-3xl px-4 py-8 grid gap-5">
      <Logo />
      <p className="notice font-semibold">Draft, pending attorney review. Last updated {LEGAL_UPDATED}.</p>
      <h1>Legal</h1>
      <p>The terms, policies and notices for HorseGPT, run by Yall Technologies LLC, a Wyoming limited liability company, doing business as HorseGPT. Questions: <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>.</p>
      {LEGAL_GROUPS.map((g) => (
        <section key={g} className="grid gap-2" aria-labelledby={`g-${g.replace(/\W+/g, "-")}`}>
          <h2 id={`g-${g.replace(/\W+/g, "-")}`}>{g}</h2>
          <ul className="grid gap-3">
            {LEGAL_PAGES.filter((p) => p.group === g).map((p) => (
              <li key={p.slug}>
                <Link href={`/legal/${p.slug}`} className="font-semibold">{p.title}</Link>
                <p className="text-muted">{p.summary}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </PublicPage>
  );
}
