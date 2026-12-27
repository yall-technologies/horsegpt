import "server-only";
import Link from "next/link";
import { Badge, ButtonLink, EmptyState } from "@core/ui";
import { readLiveFlag } from "@core/policy/live-flag";
import { getMe } from "@core/supabase/server";
import { PaperListPage } from "@features/marketplace/server";
import { SHOWN } from "../config/limits";
import { papers } from "../data/papers";
import { templates } from "../data/templates";
import { isUnder18 } from "../data/under-18";
import { isUuid } from "../domain/form";
import { GROUPS, groupOf, pageHref, pageOf, stateOf, type LegalPaper } from "../domain/paper";
import { AdultsOnly, Failed, PapersFrame, partOn } from "./frame";
import { boxClass, Part } from "./part";

const cover = "font-semibold text-ink long-text after:absolute after:inset-0 after:content-['']";
const ATTORNEYS = "/directory?q=attorney";

/** Every paper the member is on, and the contracts they can start. With the app switched off, the papers of their deals still show. */
export async function PapersHomePage({ searchParams }: { searchParams: Promise<{ horse?: string; page?: string }> }) {
  if (!(await readLiveFlag("app_contracts_legal"))) return <PaperListPage />;
  const { horse, page: asked } = await searchParams;
  const page = pageOf(asked);
  const [me, mine, library, canStart, young] = await Promise.all([getMe(), papers(undefined, page), templates(), partOn("papers_library"), isUnder18()]);
  const start = isUuid(horse) ? `?horse=${horse}` : "";
  return (
    <PapersFrame title="DealPapers" sub="Horse contracts you fill in, sign and keep." tab="papers">
      {mine.state !== "ok" || !me ? <Failed what="Your papers didn't load" /> : !mine.rows.length && !page ? <EmptyState icon="pencil" title="No papers yet" body="Start one below. Papers from your Marketplace deals show up here too." />
        : GROUPS.map((g) => ({ ...g, rows: mine.rows.slice(0, SHOWN).filter((p) => groupOf(p, me.userId) === g.key) })).filter((g) => g.rows.length).map((g) => <PaperGroup key={g.key} id={g.key} title={g.title} rows={g.rows} me={me.userId} />)}
      {(page > 0 || mine.rows.length > SHOWN) && (
        <nav aria-label="More papers" className="flex flex-wrap gap-3">
          {page > 0 && <ButtonLink href={pageHref(page - 1)} variant="secondary">Newer papers</ButtonLink>}
          {mine.rows.length > SHOWN && <ButtonLink href={pageHref(page + 1)} variant="secondary">Older papers</ButtonLink>}
        </nav>)}
      {canStart && young && <AdultsOnly />}
      {canStart && !young && (
        <Part id="start" title="Start a paper" sub="Pick a contract. You can save it half done and finish later.">
          {library.state !== "ok" ? <Failed what="The contracts didn't load" /> : (
            <ul className="grid gap-2 sm:grid-cols-2" aria-label="Contracts">{library.rows.filter((t) => t.enabled).map((t) => (
              <li key={t.key} className={`relative ${boxClass}`}>
                <Link href={`/deal-papers/new/${t.key}${start}`} className={cover}>{t.name}</Link>
                <p className="text-[15.5px] text-muted">{t.summary}</p>
              </li>))}</ul>)}
        </Part>)}
      <Part id="attorney" title="Ask an attorney" sub="A horse contract is worth an hour with somebody who knows your state's law.">
        <p><Link href={ATTORNEYS} className="inline-flex min-h-11 items-center font-semibold text-teal-dark underline underline-offset-4">Find attorneys in the directory</Link></p>
      </Part>
    </PapersFrame>
  );
}
const PaperGroup = ({ id, title, rows, me }: { id: string; title: string; rows: LegalPaper[]; me: string }) => (
  <Part id={`group-${id}`} title={title}>
    <ul className="grid gap-2" aria-label={title}>{rows.map((p) => (
      <li key={p.id} className={`relative ${boxClass}`}>
        <Link href={`/deal-papers/${p.id}`} className={cover}>{p.title || "Paper"}</Link>
        <p><Badge tone={p.status === "signed" ? "ok" : "neutral"}>{stateOf(p, me)}</Badge></p>
      </li>))}</ul>
  </Part>
);
