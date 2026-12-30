import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { noteEmptySearch } from "@core/data/note-empty-search";
import { LoadFailed } from "@/components/social/states";
import { typeLabel } from "@/lib/directory-core";
import { bizCards, findPros } from "../data/pages";
import { sponsored } from "../data/people";
import { bizSwitches } from "../data/switches";
import { bizTerms } from "../data/terms";
import { isNear, onlyOwnPages, readSearch, searchQuery, type Params } from "../domain/search";
import { placeText } from "../domain/words";
import { listedMatches } from "../services/listed-matches";
import { FindForm } from "./find-form";
import { FindShortcuts } from "./find-shortcuts";
import { ListedPart } from "./listed-part";
import { ProCard } from "./pro-card";
import { SavedSearches } from "./saved-searches";

export async function FindPage({ searchParams }: { searchParams: Promise<Params> }) {
  const s = readSearch(await searchParams), query = searchQuery(s), near = isNear(s);
  const [terms, on] = await Promise.all([bizTerms(), bizSwitches()]);
  const [pros, biz, ads] = await Promise.all([
    s.type && !s.proKind ? { rows: [], state: "ok" as const } : findPros(s), listedMatches(s), on.sponsored ? sponsored(s.proKind, s.state || null) : { rows: [] },
  ]);
  const cards = await bizCards([], pros.rows.map((r) => r.id));
  if (query === new URLSearchParams({ q: s.q }).toString() && s.q && !near && pros.state === "ok" && !biz.failed && pros.rows.length + biz.rows.length === 0) await noteEmptySearch("directory", s.q);
  const total = pros.rows[0]?.total ?? 0;
  const guess = [typeLabel(s.type) ?? "Pros", placeText(s) && `in ${placeText(s)}`].filter(Boolean).join(" ");
  return (
    <div className="mx-auto grid max-w-[760px] grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader title="Find a pro" sub="Vets, farriers, trainers, boarding barns, haulers and feed stores on HorseGPT." action={<ButtonLink href="/directory/list" icon="plus" className="max-md:hidden">List my business</ButtonLink>} />
      <Link href="/pages" className="inline-flex min-h-12 items-center gap-1 font-semibold">My pages<Icon name="chevronRight" size={18} /></Link>
      <FindShortcuts />
      <FindForm s={s} terms={terms} />
      <SavedSearches s={s} guess={guess} />
      {ads.rows.length > 0 && <ul className="grid gap-2" aria-label="Sponsored businesses">{ads.rows.map((a) => <li key={a.id}><Link href={`/profiles/${a.slug}`} className="flex flex-wrap items-center gap-2 rounded-[16px] border border-gold-line bg-gold-soft p-3.5 text-ink no-underline"><Badge tone="gold">Sponsored</Badge><strong>{a.name}</strong><span>{placeText(a)}</span></Link></li>)}</ul>}
      {pros.state === "missing" ? <EmptyState icon="search" title="The directory isn't switched on yet" body="Soon you can find vets, farriers, trainers and barns here, and save them to your own list." action={{ label: "See your own pros", href: "/directory/saved" }} />
        : pros.state === "error" ? <LoadFailed what="the directory" href={`/directory?${query}`} />
        : pros.rows.length === 0 && biz.rows.length > 0 ? <p className="rounded-[16px] border border-line bg-card p-4 text-[15.5px]" role="status">No HorseGPT member pages match yet. Listed businesses that match are below.</p>
        : pros.rows.length === 0 ? <EmptyState icon="search" title={query || near ? "No one found" : "No businesses listed yet"} body={query || near ? "Try a nearby town, any state, fewer filters, or ask everybody at once." : "When vets, farriers, trainers and barns list their HorseGPT page, they show here."} action={on.quotes && (query || near) ? { label: "Ask pros near me", href: "/directory/ask" } : { label: "List my business", href: "/directory/list" }} />
        : (
          <section aria-label="Businesses that run their own page" className="grid gap-3">
            <p className="text-[15px] text-muted" role="status">{total > pros.rows.length ? `Showing ${pros.rows.length} of ${total}` : `${total} found`}{near && !s.sort ? ", nearest first" : ""}.</p>
            <ul className="grid gap-3" aria-label="Businesses found">{pros.rows.map((e) => <li key={e.id}><ProCard e={e} card={cards.get(e.id)} /></li>)}</ul>
            <p className="text-[14px] text-muted">Each business writes its own page. Check licenses and references yourself before you book.</p>
          </section>
        )}
      {!onlyOwnPages(s) && <ListedPart s={s} biz={biz} />}
      <ButtonLink href="/directory/list" icon="plus" className="w-full md:hidden">List my business</ButtonLink>
    </div>
  );
}
