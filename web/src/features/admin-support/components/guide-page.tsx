import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink, ErrorState, PageHeader } from "@core/ui";
import { areaWords, guideBlocks } from "../domain/guide-blocks";
import { listGuides } from "../services/list-guides";

export const guideMetadata: Metadata = { title: "Guide" };

/** One guide, with a button to the screen it is about (route: /support/guides/[slug]). */
export async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const { rows: [guide], state } = await listGuides({ slug: (await params).slug });
  if (state === "error") return <ErrorState title="This guide didn't load" body="Reload the page to try again." />;
  if (!guide) notFound();
  return (
    <article className="mx-auto grid max-w-[720px] gap-4">
      <p><Link href="/support/guides" className="inline-flex min-h-11 items-center underline">All guides</Link></p>
      <PageHeader title={guide.title} sub={`For ${areaWords(guide.area).toLowerCase()}${guide.published ? "" : " (hidden from members)"}`} />
      {guideBlocks(guide.body).map((b, i) => {
        if (b.kind === "text") return <p key={i} className="text-[17px] leading-relaxed">{b.text}</p>;
        const List = b.kind === "steps" ? "ol" : "ul";
        return <List key={i} className={`grid gap-3 pl-6 text-[17px] leading-relaxed ${b.kind === "steps" ? "list-decimal" : "list-disc"}`}>{b.items.map((t) => <li key={t}>{t}</li>)}</List>;
      })}
      <div className="flex flex-wrap gap-3 pt-2">
        {guide.screen_path && <ButtonLink href={guide.screen_path} variant="primary">Go to that screen</ButtonLink>}
        <ButtonLink href="/support/new" variant="secondary">Still stuck? Contact support</ButtonLink>
      </div>
    </article>
  );
}
