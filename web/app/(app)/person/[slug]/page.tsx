import type { Metadata } from "next";
import Link from "next/link";
import { getPerson, personHorses } from "@/lib/data/entities";
import { entityHref, groupBy, isSlug, resultRefs, roleLabel, rolesLine, sexLabel } from "@/lib/entity-core";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { WrongButton } from "@/components/community/wrong-sheet";
import { count, usd } from "@/components/results/format";
import { BackLink, Figure, Note, Section, UnclaimedBadge } from "@/components/entities/bits";
import { ResultsBlock } from "@/components/entities/results-block";

export const metadata: Metadata = { title: "Person" };

// One rider, roper, breeder or owner: roles, horses and published results. Public facts only, no contact details.
export default async function PersonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const back = <BackLink href="/horse">Horses and people</BackLink>;
  const wrap = (c: React.ReactNode) => <div className="mx-auto mt-4 grid max-w-[1000px] gap-4">{back}{c}</div>;
  if (!isSlug(slug)) return wrap(<EmptyState icon="user" title="No person here" body="This link doesn't point to a person we hold." action={{ label: "Find a person", href: "/horse?kind=person" }} />);
  const [p, hs] = await Promise.all([getPerson(slug), personHorses(slug)]);
  if (p.state === "missing") return wrap(<EmptyState icon="user" title="People pages aren't switched on yet" body="They fill in once the records are connected." action={{ label: "Find results", href: "/results/find" }} />);
  if (p.state === "error") return wrap(<ErrorState title="This page didn't load" body="Nothing is lost. Try again in a minute." />);
  const x = p.rows[0];
  if (!x) return wrap(<EmptyState icon="search" title="We don't have this person" body="Search by name." action={{ label: "Find a person", href: "/horse?kind=person" }} />);

  const where = [x.city, x.state].filter(Boolean).join(", ");
  const refs = resultRefs(x.sources, ["barrel", "equine", "prca"]);
  const byRole = groupBy(hs.rows, (h) => h.role);

  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      {back}
      <PageHeader title={x.name} sub={<span className="inline-flex flex-wrap items-center gap-2">{[rolesLine(x.roles), where].filter(Boolean).join(" · ") || "Person"}<UnclaimedBadge /></span>} />

      <Card tone="cream" className="grid gap-2">
        <p className="flex items-start gap-2"><Icon name="shield" className="mt-0.5 shrink-0 text-teal" /><span><strong>Nobody has claimed this page.</strong> It is built only from public results and registries: names, places and horses. No contact details are shown.</span></p>
        <div className="flex flex-wrap gap-x-4">
          <WrongButton label="Claim this page" target={{ kind: "horse", id: x.slug, label: `${x.name} (person page)`, imported: true, fields: ["not_real", "owner"] }} />
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Figure label="Results" value={x.results != null ? count(x.results) : "0"} />
        <Figure label="Money counted" value={x.money ? usd(x.money) : "None listed"} note="Only results we hold; not lifetime earnings." />
        <Figure label="Horses" value={count(x.horses ?? hs.rows.length)} />
      </div>

      <Section id="res-h" title="Published results">
        <ResultsBlock kind="rider" refs={refs} />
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
                      <span className="shrink-0 text-right text-[14.5px] text-muted num">{h.money ? <strong className="block text-ink">{usd(h.money)}</strong> : null}{h.results ? `${count(h.results)} results` : ""}</span>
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
