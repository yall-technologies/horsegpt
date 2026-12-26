import Link from "next/link";
import { Field, Select } from "@/components/care/fields";
import { count, historyHref, usd } from "@/components/results/format";
import { ResultsTabs } from "@/components/results/results-tabs";
import { readLiveFlag } from "@core/policy/live-flag";
import { Button } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { leaders } from "../data/leaders";
import { resultNumbers } from "../data/numbers";
import { yearOf } from "../domain/lines";
import { LEADER_BY, placesOf, readPick } from "../domain/leaders";

const Frame = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto grid max-w-[1000px] gap-5">
    <PageHeader title="Leaders" sub="The barrel racing results of every year we hold, added together. Not an official or lifetime total." />
    <ResultsTabs current="leaders" />
    {children}
  </div>
);
const years = (from: string | null, to: string | null) => [...new Set([from, to].map((d) => yearOf({ event_date: d })).filter(Boolean))].join(" to ");

export async function LeadersPage({ searchParams }: { searchParams: Promise<{ who?: string; by?: string }> }) {
  const pick = readPick(await searchParams);
  if (!(await readLiveFlag("results_leaders"))) return <Frame><EmptyState icon="trophy" title="This is switched off right now" body="Season standings are open." action={{ label: "Standings", href: "/standings" }} /></Frame>;
  const n = await resultNumbers(["results_leaders_shown"]);
  const rows = n ? await leaders(pick, n.results_leaders_shown) : null;
  const places = placesOf((rows ?? []).map((r) => r[pick.by]));
  return (
    <Frame>
      <form method="get" aria-label="Pick a list" className="grid grid-cols-2 items-end gap-3 rounded-[16px] border border-line bg-card p-4 md:grid-cols-[1fr_1fr_auto]">
        <Field label="Who" htmlFor="le-who"><Select id="le-who" name="who" defaultValue={pick.kind}><option value="rider">Riders</option><option value="horse">Horses</option></Select></Field>
        <Field label="Most" htmlFor="le-by"><Select id="le-by" name="by" defaultValue={pick.by}>{Object.entries(LEADER_BY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Button type="submit" variant="primary" className="col-span-2 md:col-span-1">Show</Button>
      </form>
      {!rows ? <ErrorState title="The leaders didn't load" body="Try again in a minute." /> : !rows.length ? <EmptyState icon="trophy" title="Nobody to list yet" body="We hold no results for this list." /> : (
        <ol className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="leaders">
          {rows.map((r, i) => (
            <li key={r.ref} className="flex items-center gap-3 px-4 py-2.5 md:px-5">
              <span className="w-12 shrink-0 text-[20px] font-bold num">{places[i]}</span>
              <span className="min-w-0 flex-1">
                <Link href={historyHref(pick.kind, "barrel", r.ref)} className="inline-flex min-h-11 items-center font-semibold underline long-text">{r.name}</Link>
                <span className="block text-[14.5px] text-muted num">{years(r.first_date, r.last_date)}</span>
              </span>
              <strong className="num">{pick.by === "money" ? usd(r.money) : count(r[pick.by])}</strong>
            </li>
          ))}
        </ol>
      )}
      <p className="text-[15px] text-muted">Money adds up every class. Older years are thinner, so a long career can stand lower here than it should. Two people or horses with one name can share a line.</p>
    </Frame>
  );
}
