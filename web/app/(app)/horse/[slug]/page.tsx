import type { Metadata } from "next";
import Link from "next/link";
import { getHorse, horseOffspring, horsePeople, horseSales } from "@/lib/data/entities";
import { groupBy, isSlug, resultRefs, roleLabel, sexLabel } from "@/lib/entity-core";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { ClaimBadge, ClaimPanel, claimState } from "@/components/entities/claim-panel";
import { SourceLink } from "@/components/stallions/bits";
import { count, day, usd } from "@/components/results/format";
import { BackLink, Figure, NameLink, Note } from "@/components/entities/bits";
import { Collapsible, ShowMore } from "@/components/entities/collapsible";
import { groupNameVariants } from "@/lib/name-variants";
import { resultLists } from "@/lib/data/result-lists";
import { fullest } from "@/lib/run-words";
import { RunCountText } from "@/components/entities/run-count";
import { ResultsBlock } from "@/components/entities/results-block";
import { MaybeSameSection } from "@/components/entities/maybe-same";
import { entityHref } from "@/lib/entity-core";

export const metadata: Metadata = { title: "Horse" };

// One horse's public page: pedigree, people, offspring, published results and sales. Members can claim it (owner, breeder, trainer, rider).
export default async function HorsePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ claim?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const back = <BackLink href="/horse">Horses and people</BackLink>;
  if (!isSlug(slug)) return <div className="mx-auto mt-4 grid max-w-[1000px] gap-4">{back}<EmptyState icon="horse" title="No horse here" body="This link doesn't point to a horse we hold." action={{ label: "Find a horse", href: "/horse" }} /></div>;
  const [h, kids, people, sales, claim] = await Promise.all([getHorse(slug), horseOffspring(slug), horsePeople(slug), horseSales(slug), claimState("horse", slug)]);
  if (h.state === "missing") return <div className="mx-auto mt-4 grid max-w-[1000px] gap-4">{back}<EmptyState icon="horse" title="Horse pages aren't switched on yet" body="They fill in once the horse records are connected." action={{ label: "Find results", href: "/results/find" }} /></div>;
  if (h.state === "error") return <div className="mx-auto mt-4 grid max-w-[1000px] gap-4">{back}<ErrorState title="This horse page didn't load" body="Nothing is lost. Try again in a minute." /></div>;
  const x = h.rows[0];
  if (!x) return <div className="mx-auto mt-4 grid max-w-[1000px] gap-4">{back}<EmptyState icon="search" title="We don't have this horse" body="It may have been merged with another record, or it was only a stand-in like &quot;Horse 1&quot; that a rider typed at entry. Search by name." action={{ label: "Find a horse", href: "/horse" }} /></div>;

  const facts = [sexLabel(x.sex), x.breed, x.foal_year ? `foaled ${x.foal_year}` : null, x.color].filter(Boolean).join(" · ");
  const refs = resultRefs(x.sources, ["barrel", "equine"]);
  const lists = await resultLists("horse", refs);
  const both = fullest(lists.map((l) => l.count));
  const byRole = groupBy(people.rows, (p) => p.role);
  const paid = sales.rows.filter((s) => s.price != null);

  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      {back}
      <PageHeader title={x.name} sub={<span className="inline-flex flex-wrap items-center gap-2">{facts || "Horse"}<ClaimBadge state={claim} /></span>} />

      <ClaimPanel kind="horse" slug={x.slug} name={x.name} state={claim} msg={sp.claim} wrong={{ kind: "horse", id: x.slug, label: `${x.name} (horse page)`, imported: true, fields: ["owner", "sire", "dam", "not_real"], current: { sire: x.sire_name, dam: x.dam_name } }} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Figure label="Runs" value={count(both.runs)} note="Every time they competed, counted once." />
        <Figure label="Class results" value={count(both.class_results)} note="One run can count in several classes." />
        <Figure label="Money counted" value={x.money ? usd(x.money) : "None listed"} note="Only results we hold; not lifetime earnings." />
        <Figure label="Offspring" value={count(x.offspring ?? kids.rows.length)} />
        <Figure label="Sales on file" value={count(x.sales ?? sales.rows.length)} />
      </div>

      <Collapsible id="ped-h" title="Pedigree">
        <dl className="grid gap-x-6 gap-y-3 rounded-[16px] border border-line bg-card p-4 sm:grid-cols-2 md:p-5">
          <div><dt className="text-[14.5px] font-semibold text-muted">Sire</dt><dd><NameLink name={x.sire_name} slug={x.sire_slug} /></dd></div>
          <div><dt className="text-[14.5px] font-semibold text-muted">Dam</dt><dd><NameLink name={x.dam_name} slug={x.dam_slug} /></dd></div>
          <div><dt className="text-[14.5px] font-semibold text-muted">Dam&apos;s sire</dt><dd>{x.dam_sire_name ? <span className="long-text">{x.dam_sire_name}</span> : <span className="text-muted">Not listed</span>}</dd></div>
          <div><dt className="text-[14.5px] font-semibold text-muted">Breeder</dt><dd>{x.breeder_name ? <NameLink name={x.breeder_name} slug={x.breeder_slug} kind="person" /> : <span className="text-muted">Not listed</span>}</dd></div>
        </dl>
        {(x.is_sire || x.sire_name) && (
          <ul className="grid gap-2 sm:grid-cols-2">
            {x.is_sire && <li><Link href={`/stallions/${encodeURIComponent(x.name)}`} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-card px-4 text-ink no-underline hover:bg-side hover:text-ink"><Icon name="horse" className="text-teal" /><span className="flex-1 font-semibold">Stallion page: programs and fees</span><Icon name="chevronRight" className="text-muted" /></Link></li>}
            {x.is_sire && <li><Link href={`/sires/${encodeURIComponent(x.name)}`} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-card px-4 text-ink no-underline hover:bg-side hover:text-ink"><Icon name="ribbon" className="text-teal" /><span className="flex-1 font-semibold">Offspring results (sire page)</span><Icon name="chevronRight" className="text-muted" /></Link></li>}
          </ul>
        )}
      </Collapsible>

      <MaybeSameSection kind="horse" slug={x.slug} />

      <Collapsible id="res-h" title="Published results" count={both.class_results}>
        <ResultsBlock kind="horse" lists={lists} />
      </Collapsible>

      <Collapsible id="ppl-h" title="People" count={people.rows.length ? byRole.reduce((t, [, ps]) => t + groupNameVariants(ps).length, 0) : 0}>
        {people.state === "error" ? <ErrorState title="People can't be read right now" body="Try again in a minute." />
          : !byRole.length ? <Note>No riders, owners or breeders are linked to this horse yet.</Note>
          : (
            <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
              {byRole.map(([role, ps]) => (
                <li key={role} className="grid gap-1 px-4 py-3 md:grid-cols-[150px_1fr] md:px-5">
                  <h3 className="text-[16px]">{roleLabel(role)}</h3>
                  <ul className="flex flex-wrap gap-x-5 gap-y-1">
                    {groupNameVariants(ps).map((g) => (
                      <li key={g.primary.slug}>
                        <Link href={entityHref("person", g.primary.slug)} className="inline-flex min-h-11 items-center font-semibold underline">{g.primary.name}</Link>
                        {g.n ? <span className="text-[14.5px] text-muted num"> · {g.n} {g.n === 1 ? "entry" : "entries"}</span> : null}
                        {g.variants.length > 0 && (
                          <details className="text-[14.5px] text-muted">
                            <summary className="min-h-8 cursor-pointer">Also listed as {g.variants.length} other {g.variants.length === 1 ? "spelling" : "spellings"}</summary>
                            <ul className="ml-4 list-disc pb-1">
                              {g.variants.map((v) => <li key={v.slug}><Link href={entityHref("person", v.slug)}>{v.name}</Link>{v.n ? ` · ${v.n}` : ""}</li>)}
                            </ul>
                          </details>
                        )}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
      </Collapsible>

      <Collapsible id="kid-h" title="Offspring" count={kids.rows.length}>
        {kids.state === "error" ? <ErrorState title="Offspring can't be read right now" body="Try again in a minute." />
          : !kids.rows.length ? <Note>No offspring on file.</Note>
          : (
            <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
              <ShowMore label="offspring">{kids.rows.map((k) => (
                <li key={k.slug}>
                  <Link href={entityHref("horse", k.slug)} className="flex min-h-14 items-center gap-3 px-4 py-2.5 text-ink no-underline hover:bg-side md:px-5">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold underline long-text">{k.name}</span>
                      <span className="block text-[14.5px] text-muted">{[sexLabel(k.sex), k.foal_year, k.other_parent_name ? `with ${k.other_parent_name}` : null].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="shrink-0 text-right text-[14.5px] text-muted num">{k.money ? <strong className="block text-ink">{usd(k.money)}</strong> : null}{k.results ? <RunCountText results={k.results} both={k.both} /> : null}</span>
                    <Icon name="chevronRight" size={18} className="text-muted" />
                  </Link>
                </li>
              ))}</ShowMore>
            </ul>
          )}
      </Collapsible>

      <Collapsible id="sale-h" title="Sales" count={sales.rows.length}>
        {sales.state === "error" ? <ErrorState title="Sales can't be read right now" body="Try again in a minute." />
          : !sales.rows.length ? <Note>No public sale results on file.</Note>
          : (
            <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
              <ShowMore label="sales">{sales.rows.map((s, i) => (
                <li key={i} className="grid gap-0.5 px-4 py-3 md:grid-cols-[1fr_auto] md:items-center md:px-5">
                  <span className="min-w-0">
                    <span className="block font-semibold long-text">{s.sale_name ?? "Sale"}</span>
                    <span className="block text-[14.5px] text-muted">{[s.sale_date ? day(s.sale_date) : null, s.hip ? `Hip ${s.hip}` : null, s.status].filter(Boolean).join(" · ")}</span>
                    <span className="block text-[15px]"><SourceLink href={s.source_url} label={s.source_label ?? "Sale result"} /></span>
                  </span>
                  <span className="font-bold num">{s.price != null ? usd(s.price) : <Badge>No price listed</Badge>}</span>
                </li>
              ))}</ShowMore>
            </ul>
          )}
        {paid.length > 0 && <p className="text-[15px] text-muted">Prices are as published by the sale. Buyer and consignor names are not shown.</p>}
      </Collapsible>
    </div>
  );
}
