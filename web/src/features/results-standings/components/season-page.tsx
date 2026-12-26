import Link from "next/link";
import { Field, Select } from "@/components/care/fields";
import { Figure } from "@/components/results/figure";
import { ResultsTabs } from "@/components/results/results-tabs";
import { count, usd } from "@/components/results/format";
import { Button } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { myLists } from "../data/my-lists";
import { myMarks } from "../data/members";
import { resultNumbers } from "../data/numbers";
import { seasonOf, seasonRecap, type SeasonKind } from "../domain/season";
import { seasonRows } from "../domain/season-rows";
import { FormStrip } from "./form-strip";
import { SeasonGoals } from "./season-goals";
import { SeasonTable } from "./season-table";

const CENTS = 100;
const Frame = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto grid max-w-[1000px] gap-5">
    <PageHeader title="My season" sub="Your own published runs, what they paid and what they cost." />
    <ResultsTabs current="season" />
    {children}
  </div>
);

/** My published runs of one season, with the entry fees I wrote down set against what I won. */
export async function SeasonPage({ searchParams }: { searchParams: Promise<{ year?: string; by?: string }> }) {
  const q = await searchParams;
  const [mine, marks, n] = await Promise.all([myLists(), myMarks(), resultNumbers(["results_season_month", "results_form_runs"])]);
  if (mine.state === "error" || !marks || !n) return <Frame><ErrorState title="Your season didn't load" body="Try again in a minute." /></Frame>;
  if (mine.state === "none") {
    return <Frame><EmptyState icon="ribbon" title="Show us which runs are yours" body="Find your name, open your page and tap Claim this page. Once it's yours, your season adds itself up here." action={{ label: "Find my page", href: "/horse?kind=person" }} /></Frame>;
  }
  const kind: SeasonKind = q.by === "calendar" ? "calendar" : "rodeo";
  const inSeason = (day: string | null) => seasonOf(day, kind, n.results_season_month);
  const years = [...new Set([...mine.lines, ...marks].map((l) => inSeason(l.event_date)).filter((y) => y !== null))].sort((a, b) => b - a);
  const year = years.find((y) => String(y) === q.year) ?? years[0];
  if (year === undefined) return <Frame><EmptyState icon="ribbon" title="No published runs yet" body="We have your page but no results under it yet." /></Frame>;
  const lines = mine.lines.filter((l) => inSeason(l.event_date) === year);
  const s = seasonRecap(lines);
  const fees = marks.filter((m) => inSeason(m.event_date) === year && m.entry_fee_cents != null);
  const spent = fees.reduce((t, m) => t + (m.entry_fee_cents ?? 0), 0) / CENTS;
  return (
    <Frame>
      <form method="get" aria-label="Pick a season" className="grid grid-cols-2 items-end gap-3 rounded-[16px] border border-line bg-card p-4 md:grid-cols-4">
        <Field label="Season" htmlFor="se-year"><Select id="se-year" name="year" defaultValue={String(year)}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</Select></Field>
        <Field label="Count by" htmlFor="se-by"><Select id="se-by" name="by" defaultValue={kind}><option value="rodeo">Rodeo season</option><option value="calendar">Calendar year</option></Select></Field>
        <Button type="submit" variant="primary" className="col-span-2 md:col-span-1">Show season</Button>
      </form>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Figure label="Money counted" value={usd(s.money)} />
        <Figure label="Entry fees I added" value={usd(spent)} note={`${count(fees.length)} / ${count(s.runs)}`} />
        <Figure label="Won minus fees" value={usd(s.money - spent)} />
        <Figure label="Shows" value={count(s.shows)} />
        <Figure label="Runs" value={count(s.runs)} />
        <Figure label="Wins" value={count(s.won)} />
        <Figure label="Checks" value={count(s.paid)} />
      </div>
      <p className="text-[15px] text-muted">Fees only count for the runs you added one to. Open a run to add its fee. Fuel, stalls and other costs are in <Link href="/money" className="underline">Money</Link>.</p>
      <p><a href="/results/season/download" download className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-line bg-card px-4 text-[15px] font-semibold text-ink no-underline hover:bg-soft">Download my runs and fees</a></p>
      <SeasonGoals season={year} by={kind} recap={s} />
      <SeasonTable rows={seasonRows(mine.lines, marks, kind, n.results_season_month)} by={kind} />
      <FormStrip lines={lines} most={n.results_form_runs} />
      {s.horses.length > 0 && (
        <section aria-labelledby="sh-h" className="grid gap-2">
          <h2 id="sh-h">By horse</h2>
          <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
            {s.horses.map((h) => (
              <li key={h.name} className="flex flex-wrap items-center justify-between gap-x-4 px-4 py-3 md:px-5">
                <span className="font-semibold long-text">{h.name}</span>
                <span className="text-[15.5px] num">{count(h.runs)} {h.runs === 1 ? "run" : "runs"} · {count(h.won)} {h.won === 1 ? "win" : "wins"} · <strong>{usd(h.money)}</strong></span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Frame>
  );
}
