import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { entityNames, getPerson, personHorses } from "@/lib/data/entities";
import { entityHref, groupBy, isSlug, resultRefs, roleLabel, rolesLine, sexLabel } from "@/lib/entity-core";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { ClaimBadge, ClaimPanel, claimState } from "@/components/entities/claim-panel";
import { count, usd } from "@/components/results/format";
import { BackLink, Figure, Note, Section } from "@/components/entities/bits";
import { resultLists } from "@/lib/data/result-lists";
import { fullest } from "@/lib/run-words";
import { RunCountText } from "@/components/entities/run-count";
import { ResultsBlock } from "@/components/entities/results-block";
import { OtherNames } from "@/components/entities/other-names";
import { MaybeSameSection } from "@/components/entities/maybe-same";

export const metadata: Metadata = { title: "Person" };

// One rider, roper, breeder or owner: roles, horses and published results. Public facts only, no contact details.
export default async function PersonPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ claim?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const back = <BackLink href="/horse">Horses and people</BackLink>;
  const wrap = (c: React.ReactNode) => <div className="mx-auto mt-4 grid max-w-[1000px] gap-4">{back}{c}</div>;
  if (!isSlug(slug)) return wrap(<EmptyState icon="user" title="No person here" body="This link doesn't point to a person we hold." action={{ label: "Find a person", href: "/horse?kind=person" }} />);
  const [p, hs, claim, names] = await Promise.all([getPerson(slug), personHorses(slug), claimState("person", slug), entityNames(slug)]);
  if (p.state === "missing") return wrap(<EmptyState icon="user" title="People pages aren't switched on yet" body="They fill in once the records are connected." action={{ label: "Find results", href: "/results/find" }} />);
  if (p.state === "error") return wrap(<ErrorState title="This page didn't load" body="Nothing is lost. Try again in a minute." />);
  const x = p.rows[0];
  if (!x) return wrap(<EmptyState icon="search" title="We don't have this person" body="Search by name." action={{ label: "Find a person", href: "/horse?kind=person" }} />);
  if (x.slug !== slug) redirect(entityHref("person", x.slug)); // this name was joined to the person's main page

  const where = [x.city, x.state].filter(Boolean).join(", ");
  const refs = resultRefs(x.sources, ["barrel", "equine", "prca"]);
  const lists = await resultLists("rider", refs);
  const both = fullest(lists.map((l) => l.count));
  const aka = names.rows.filter((r) => r.what === "name").map((r) => r.name);
  const many = refs.length > 1; // the totals above are one list, never a sum: the same run can be in two lists
  const byRole = groupBy(hs.rows, (h) => h.role);

  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      {back}
      <PageHeader title={x.name} sub={<span className="inline-flex flex-wrap items-center gap-2">{[rolesLine(x.roles), where].filter(Boolean).join(" · ") || "Person"}<ClaimBadge state={claim} /></span>} />

      <ClaimPanel kind="person" slug={x.slug} name={x.name} state={claim} msg={sp.claim} wrong={{ kind: "horse", id: x.slug, label: `${x.name} (person page)`, imported: true, fields: ["not_real", "owner"] }} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Figure label={many ? "Runs in the longest list" : "Runs"} value={count(both.runs)} note={many ? "Not a total. Every list is below." : "Every time they competed, counted once."} />
        <Figure label={many ? "Class results in the longest list" : "Class results"} value={count(both.class_results)} note="One run can count in several classes." />
        <Figure label={many ? "Money in the biggest list" : "Money counted"} value={x.money ? usd(x.money) : "None listed"} note={many ? "Not a total. The same run can be in two lists, so we don't add them up." : "Only results we hold; not lifetime earnings."} />
        <Figure label="Horses" value={count(x.horses ?? hs.rows.length)} />
      </div>

      <OtherNames rows={names.rows} page={x.name} />

      <MaybeSameSection kind="person" slug={x.slug} />

      <Section id="res-h" title="Published results">
        <ResultsBlock kind="rider" lists={lists} names={[x.name, ...aka]} />
      </Section>

      <Section id="hs-h" title="Horses">
        {hs.state === "error" ? <ErrorState title="Horses can't be read right now" body="Try again in a minute." />
          : !byRole.length ? <Note>No horses are linked to this person yet.</Note>
          : byRole.map(([role, rows]) => (
            <div key={role} className="grid gap-2">
              <h3 className="text-[17px]">{roleLabel(role)} <span className="font-normal text-muted num">({rows.length})</span></h3>
              <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
                {rows.map((h) => (
                  <li key={`${role}-${h.slug}`}>
                    <Link href={entityHref("horse", h.slug)} className="flex min-h-14 items-center gap-3 px-4 py-2.5 text-ink no-underline hover:bg-side md:px-5">
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold underline long-text">{h.name}</span>
                        <span className="block text-[14.5px] text-muted">{[sexLabel(h.sex), h.foal_year, h.sire_name ? `by ${h.sire_name}` : null].filter(Boolean).join(" · ")}</span>
                      </span>
                      <span className="shrink-0 text-right text-[14.5px] text-muted num">{h.money ? <strong className="block text-ink">{usd(h.money)}</strong> : null}{h.results ? <RunCountText results={h.results} both={h.both} /> : null}</span>
                      <Icon name="chevronRight" size={18} className="text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
      </Section>
    </div>
  );
}
