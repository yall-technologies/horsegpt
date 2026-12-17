import type { Metadata } from "next";
import Link from "next/link";
import { findPrograms } from "@/lib/data/results-read";
import { myNominations } from "@/lib/data/programs";
import { upcomingForNominations } from "@/lib/data/program-deadlines";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { ResultsTabs } from "@/components/results/results-tabs";
import { LiveSearch } from "@/components/results/live-search";
import { DeadlineList, NominationList } from "@/components/results/nominations";
import { count } from "@/components/results/format";

export const metadata: Metadata = { title: "Incentives and futurities" };

// Incentive, futurity and stallion programs: browse fees and deadlines, and keep track of the horses you nominated.
export default async function ProgramsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q: raw = "" } = await searchParams;
  const q = raw.trim().slice(0, 80);
  const [progs, noms] = await Promise.all([findPrograms(q), myNominations()]);
  const up = noms.ok && noms.data.length ? await upcomingForNominations(noms.data) : null;
  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      <PageHeader title="Results" sub="Incentive, futurity and stallion programs: fees, due dates and events, and the horses you've nominated." />
      <ResultsTabs current="programs" />

      <section aria-labelledby="mine-h" className="grid gap-3">
        <h2 id="mine-h">Your nominations</h2>
        {!noms.ok ? <ErrorState title="Your nominations can't be read right now" body={noms.error} />
          : !noms.data.length ? <p className="rounded-[12px] border border-line bg-card px-4 py-3 text-[15.5px]">No horses nominated yet. Open a program below and nominate one of your horses.</p>
          : <NominationList rows={noms.data} slugOf={up?.slugs} />}
      </section>

      {up && (
        <section aria-labelledby="due-h" className="grid gap-3">
          <h2 id="due-h">Upcoming deadlines</h2>
          {up.rows.length ? <DeadlineList rows={up.rows} />
            : <p className="rounded-[12px] border border-line bg-card px-4 py-3 text-[15.5px]">No upcoming fee deadlines for your nominated horses in the next year.</p>}
        </section>
      )}

      <section aria-labelledby="find-h" className="grid gap-3">
        <h2 id="find-h">Programs</h2>
        <LiveSearch value={q} label="Find a program" placeholder="For example: Barrel Futurities of America" min={0} />
        {!progs.ok ? <ErrorState title={progs.offline ? "Programs aren't connected yet" : "Programs can't be read right now"} body={progs.error} />
          : !progs.data.length ? <EmptyState icon="ribbon" title={q ? `No program matching “${q}”` : "No programs listed yet"} body="Try a shorter name or the program's initials." />
          : (
            <ul className="grid gap-2 md:grid-cols-2">
              {progs.data.map((p) => (
                <li key={p.slug}>
                  <Link href={`/programs/${encodeURIComponent(p.slug)}`} className="flex min-h-16 items-center gap-3 rounded-[16px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold underline long-text">{p.name}</span>
                      <span className="block text-[14.5px] text-muted num">
                        {[p.years?.length ? p.years.slice(0, 3).join(", ") : null, `${count(p.fee_items)} fees and deadlines`, p.events ? `${count(p.events)} events` : null, p.payouts ? `${count(p.payouts)} payouts` : null].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <Icon name="chevronRight" size={18} className="text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
      </section>
    </div>
  );
}
