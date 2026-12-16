import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Logo } from "@/components/logo";
import { LegalText } from "@/components/legal-text";
import { PublicPage } from "@/components/public-page";
import { LEGAL_PAGES, LEGAL_UPDATED, legalPage } from "@/lib/legal";

export const dynamicParams = false;

export function generateStaticParams() {
  return LEGAL_PAGES.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = legalPage((await params).slug);
  return p ? { title: p.title, description: p.summary } : {};
}

export default async function LegalPageView({ params }: { params: Promise<{ slug: string }> }) {
  const page = legalPage((await params).slug);
  if (!page) notFound();
  return (
    <PublicPage className="mx-auto max-w-3xl px-4 py-8 grid gap-5">
      <Logo />
      <p className="notice font-semibold">Draft, pending attorney review. Last updated {LEGAL_UPDATED}.</p>
      <nav aria-label="Breadcrumb"><Link href="/legal">Legal</Link></nav>
      <h1>HorseGPT {page.title}</h1>
      <p className="text-muted">{page.summary}</p>
      {page.sections.map((s, i) => (
        <section key={i} className="grid gap-2" aria-labelledby={`s${i}`}>
          <h2 id={`s${i}`}>{s.heading}</h2>
          {s.blocks.map((b, j) =>
            "list" in b ? (
              <ul key={j} className="list-disc pl-6 grid gap-1">
                {b.list.map((x, n) => <li key={n}><LegalText text={x} /></li>)}
              </ul>
            ) : (
              <p key={j}><LegalText text={b.text} /></p>
            ),
          )}
        </section>
      ))}
      <p><Link href="/legal">All legal pages</Link></p>
    </PublicPage>
  );
}
