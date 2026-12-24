import Link from "next/link";
import { ENTITY_TABS, type EntityTab } from "@/lib/entity-core";
import { searchEntities } from "@/lib/data/entities";
import { recordSpelling } from "@/lib/data/spelling";
import { withSpelling } from "@/lib/spelling-core";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { SpellingNote } from "./spelling-note";
import { EntityRow } from "./bits";

/**
 * Entity hits for a typed name: used on /horse and on the results finder.
 * Every typed word must start a word in the name, in any order, so "kinsel" finds Hailey Kinsel.
 * With pageHref, it pages: asks for one extra row to know whether a next page exists.
 */
export async function EntityHits({ q, tab = "all", heading, limit = 40, page = 1, pageHref }: {
  q: string; tab?: EntityTab; heading?: string; limit?: number; page?: number; pageHref?: (page: number, words: string) => string;
}) {
  const pg = pageHref ? Math.max(1, Math.min(page, 100)) : 1;
  const offset = (pg - 1) * limit;
  const { found: r, spelling } = await withSpelling(q, (words) => searchEntities(words, tab, pageHref ? limit + 1 : limit, offset),
    (x) => pg === 1 && x.state === "ok" && !x.rows.length, recordSpelling);
  const words = spelling ?? q;
  if (r.state === "missing") return <EmptyState icon="horse" title="Horse and people pages aren't switched on yet" body="They fill in once the horse and people records are connected. Published results still work in Find results." action={{ label: "Find results", href: "/results/find" }} />;
  if (r.state === "error") return <ErrorState title="Horses and people can't be searched right now" body="Nothing is lost. Try again in a minute." />;
  const more = !!pageHref && r.rows.length > limit;
  const rows = r.rows.slice(0, limit);
  if (!rows.length) {
    const what = tab === "all" ? "horse or person" : ENTITY_TABS.find((t) => t.key === tab)!.label.toLowerCase().replace(/s$/, "");
    if (pg > 1 && pageHref) return <EmptyState icon="search" title="No more matches" body="That's every name we hold for this search." action={{ label: "Back to the first page", href: pageHref(1, q) }} />;
    return <EmptyState icon="search" title={`No ${what} named “${q}”`} body="Check the spelling, or type part of the name: any word works, like a last name or a horse's middle word." />;
  }
  const from = offset + 1, to = offset + rows.length;
  const title = heading ?? (pageHref && (pg > 1 || more) ? `Matches ${from}–${to}${more ? "" : ` of ${to}`}` : `${rows.length} ${rows.length === 1 ? "match" : "matches"}`);
  return (
    <section aria-labelledby="ent-h" className="grid gap-2">
      <h2 id="ent-h" className="text-[17px]">{title}</h2>
      <SpellingNote typed={q} spelling={spelling} />
      <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">{rows.map((h) => <EntityRow key={`${h.kind}-${h.slug}`} hit={h} />)}</ul>
      {pageHref && (pg > 1 || more) && (
        <nav aria-label="More matches" className="flex items-center justify-between gap-3 pt-1">
          {pg > 1 ? <Link href={pageHref(pg - 1, words)} className="rounded-full border border-line bg-card px-4 py-2 text-[15px]" data-testid="ent-prev">Previous</Link> : <span />}
          <span className="text-[14px] text-muted">Page {pg}</span>
          {more ? <Link href={pageHref(pg + 1, words)} className="rounded-full border border-line bg-card px-4 py-2 text-[15px]" data-testid="ent-next">Next {limit}</Link> : <span />}
        </nav>
      )}
    </section>
  );
}
