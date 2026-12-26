import type { Metadata } from "next";
import Link from "next/link";
import { disciplines, standingsBoards, type Discipline } from "@/lib/data/results-read";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { SourceFreshness } from "@features/results-standings/server";
import { ResultsTabs } from "@/components/results/results-tabs";
import { count } from "@/components/results/format";

export const metadata: Metadata = { title: "Results coverage" };

const FAMILY: Record<string, string> = {
  rodeo_timed: "Timed rodeo events", rodeo_rough: "Rough stock", judged_cattle: "Cattle events", judged_pattern: "Pattern and reining",
  racing: "Racing", english_sport: "English and sport", western_pleasure: "Western show", driving: "Driving", endurance: "Endurance",
};
const familyName = (f: string) => FAMILY[f] ?? f.replace(/_/g, " ").replace(/^./, (m) => m.toUpperCase());

// Every discipline with how many published results we hold, including the ones we don't have yet.
export default async function DisciplinesPage() {
  const [d, b] = await Promise.all([disciplines(), standingsBoards()]);
  const boards = new Set(b.ok ? b.data.map((x) => x.board) : []);
  const header = (
    <>
      <PageHeader title="Results" sub="What we hold, by discipline. Numbers are results in our database today, not everything ever run." />
      <ResultsTabs current="disciplines" />
    </>
  );
  if (!d.ok) return <div className="mx-auto grid max-w-[1000px] gap-4">{header}<ErrorState title={d.offline ? "Published results aren't connected yet" : "Coverage can't be read right now"} body={d.error} /></div>;
  if (!d.data.length) return <div className="mx-auto grid max-w-[1000px] gap-4">{header}<EmptyState icon="database" title="No disciplines listed yet" /></div>;
  const fams = new Map<string, Discipline[]>();
  for (const x of d.data) fams.set(x.family, [...(fams.get(x.family) ?? []), x]);
  const total = d.data.reduce((t, x) => t + x.results, 0);
  const none = d.data.filter((x) => !x.results).length;
  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      {header}
      <p className="text-[15.5px] num">{count(total)} results across {d.data.length - none} disciplines{none ? `. ${none} ${none === 1 ? "discipline has" : "disciplines have"} no results yet.` : "."}</p>
      <SourceFreshness />
      {[...fams].map(([f, list]) => (
        <section key={f} aria-labelledby={`f-${f}`} className="grid gap-2">
          <h2 id={`f-${f}`} className="text-[19px]">{familyName(f)}</h2>
          <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
            {list.map((x) => (
              <li key={x.id} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 md:px-5">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{x.name}</p>
                  <p className="text-[14.5px] text-muted num">
                    {x.results ? [x.events ? `${count(x.events)} events` : null, x.first_year && x.last_year ? `${x.first_year} to ${x.last_year}` : null].filter(Boolean).join(" · ") || "Events and years not listed" : "Nothing published here yet"}
                  </p>
                </div>
                {x.results ? <p className="font-bold num">{count(x.results)} results</p> : <Badge tone="neutral">No results yet</Badge>}
                {boards.has(`eq_${x.id}`) && <Link href={`/standings?board=eq_${x.id}`} className="inline-flex min-h-11 items-center font-semibold underline">Standings<span className="sr-only"> for {x.name}</span></Link>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
