import type { Metadata } from "next";
import Link from "next/link";
import { wikiStats } from "../services/wiki-stats";
import { wikiSubjects } from "../services/wiki-subjects";
import { KIND_LABEL, cleanQ, day, fieldLabel, isWikiKind, wikiHref, type WikiKind } from "../domain/wiki-core";
import { Badge } from "@core/ui/badge";
import { Button, ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";

const BARE_5000 = 5000;
export const wikiMetadata: Metadata = { title: "Horse wiki" };

const SIZE = 30;
type SP = { q?: string; kind?: string; offset?: string };

// HorseGPT's own horse wiki: every fact the chat has found (on the web or in our results database), by horse,
// rider and event, each with its source and the date it was true. Members check, vote and suggest corrections.
export async function WikiPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = cleanQ(sp.q);
  const kind: WikiKind | null = isWikiKind(sp.kind) ? sp.kind : null;
  const offset = Math.max(0, Math.min(BARE_5000, Number(sp.offset) || 0));
  const [stats, list] = await Promise.all([wikiStats(), wikiSubjects(kind, q, offset, SIZE)]);
  const s = stats.data;
  const total = list.data[0]?.total ?? 0;
  const href = (o: { kind?: WikiKind | null; offset?: number }) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    const k = o.kind === undefined ? kind : o.kind;
    if (k) p.set("kind", k);
    if (o.offset) p.set("offset", String(o.offset));
    const t = p.toString();
    return `/wiki${t ? `?${t}` : ""}`;
  };
  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      <PageHeader title="Horse wiki"
        sub={s ? <>{s.facts.toLocaleString("en-US")} facts on {s.horses.toLocaleString("en-US")} horses, {s.people.toLocaleString("en-US")} riders and people, and {s.events.toLocaleString("en-US")} events. It grows with every answer.</>
          : "Every fact HorseGPT has found, with where it came from."} />

      <form action="/wiki" method="get" role="search" className="flex flex-col gap-2 sm:flex-row">
        {kind && <input type="hidden" name="kind" value={kind} />}
        <label className="sr-only" htmlFor="wiki-q">Search the horse wiki</label>
        <input id="wiki-q" name="q" defaultValue={q} maxLength={80} placeholder="A horse, rider or event, like Kentucky Derby or Sample Iron Blaze"
          className="min-h-12 flex-1 rounded-[12px] border border-control-line bg-card px-4 text-[16px]" />
        <Button type="submit" variant="primary" icon="search">Search</Button>
      </form>

      <Tabs label="What to browse" current={kind ?? "all"} items={[
        { key: "all", label: "All", href: href({ kind: null }) },
        { key: "horse", label: KIND_LABEL.horse.many, href: href({ kind: "horse" }) },
        { key: "person", label: "Riders", href: href({ kind: "person" }) },
        { key: "event", label: KIND_LABEL.event.many, href: href({ kind: "event" }) },
      ]} />

      {list.state !== "ok" ? (
        <ErrorState title={list.state === "missing" ? "The horse wiki isn't switched on yet" : "The horse wiki can't be read right now"} body="Nothing is lost. Try again in a minute." />
      ) : !list.data.length ? (
        <EmptyState icon="book" title={q ? `Nothing saved about “${q}” yet` : "Nothing saved here yet"}
          body={<>Ask the chat about it. What it finds, on the web or in our results, is saved here with its source.</>}
          action={{ label: "Ask the chat", href: `/chat${q ? `?q=${encodeURIComponent(q)}` : ""}` }} />
      ) : (
        <>
          <p className="text-[15px] text-muted">{total.toLocaleString("en-US")} {total === 1 ? "page" : "pages"}{q ? ` matching “${q}”` : ""}</p>
          <ul className="grid gap-3 md:grid-cols-2">
            {list.data.map((r) => (
              <li key={`${r.subject_kind}|${r.subject_ref}`}>
                <Link href={wikiHref(r.subject_kind, r.subject_ref)} className="block h-full rounded-[16px] border border-line bg-card p-4 no-underline hover:border-line-strong md:p-5">
                  <div className="flex items-start gap-3">
                    <Icon name={r.subject_kind === "horse" ? "horse" : r.subject_kind === "person" ? "user" : "flag"} className="mt-0.5 shrink-0 text-muted" />
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-[17px] font-semibold text-ink">{r.subject_ref}</p>
                      <p className="text-[14.5px] text-muted">{KIND_LABEL[r.subject_kind]?.one ?? "Other"} · {r.facts} {r.facts === 1 ? "fact" : "facts"} · checked {day(r.last_checked)}</p>
                      <p className="mt-1 line-clamp-1 text-[14.5px] text-ink">{r.sample_fields.map(fieldLabel).join(" · ")}</p>
                    </div>
                    {r.disputed > 0 && <Badge tone="warn">{r.disputed} being checked</Badge>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            {offset > 0 && <ButtonLink href={href({ offset: Math.max(0, offset - SIZE) })} size="sm">Back</ButtonLink>}
            {offset + SIZE < total && <ButtonLink href={href({ offset: offset + SIZE })} size="sm">More</ButtonLink>}
          </div>
        </>
      )}

      <Card tone="cream" className="grid gap-2">
        <h2>How the wiki stays right</h2>
        <p>Every fact shows where it came from and the date it was true. When sources disagree, both values stay on the page. Anyone can say a fact looks wrong and send proof; a reviewer decides. A vote never beats a registry, association or our published results, and nothing is ever deleted.</p>
        <p><Link href="/trust">How records are labeled</Link></p>
      </Card>
    </div>
  );
}
