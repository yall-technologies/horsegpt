import type { Metadata } from "next";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { addDays, addMonths, todayIn } from "@/lib/care-dates";
import { stockNumbers } from "../data/rules";
import { allAnimals, allBreeding } from "../data/stock";
import { carrying } from "../domain/ready";
import { isHere } from "../domain/words";
import { BirthsDue, BirthsPast } from "./births-lists";
import { StockNav } from "./stock-nav";

export const birthsMetadata: Metadata = { title: "Births" };
const YEAR_MONTHS = 12;

// Who is carrying, who is due, and what was born in the last year.
export async function BirthsPage() {
  const today = todayIn(await getTz());
  const [breeding, animals, n, jobs] = await Promise.all([allBreeding(), allAnimals(), stockNumbers(), readLiveFlag("stock_jobs")]);
  const head = <><PageHeader title="Births" sub="Who is due, and what was born in the last 12 months." /><StockNav current="births" jobs={jobs} /></>;
  if (breeding.failed || animals.failed) return <>{head}<ErrorState title="Your breeding records can't be read right now" body="Nothing is lost. Try again in a minute." /></>;
  const byId = new Map(animals.rows.map((a) => [a.id, a]));
  const open = carrying(breeding.rows).filter((c) => { const a = byId.get(c.stockId); return a && isHere(a); });
  const since = addMonths(today, -YEAR_MONTHS);
  const past = breeding.rows.filter((r) => (r.step === "birth" || r.step === "loss") && r.on_date >= since).sort((a, b) => b.on_date.localeCompare(a.on_date));
  const soon = addDays(today, n.stock_births_soon_days);
  const groups = [
    { title: "Overdue", rows: open.filter((c) => c.due && c.due < today) },
    { title: `Due in the next ${n.stock_births_soon_days} days`, rows: open.filter((c) => c.due && c.due >= today && c.due <= soon) },
    { title: "Due later", rows: open.filter((c) => c.due && c.due > soon) },
    { title: "No due day written down", rows: open.filter((c) => !c.due) },
  ];
  return (
    <>
      {head}
      <p className="mb-4 text-muted">To start, open a mother, go to the Family tab and log the breeding.</p>
      {open.length === 0 ? <EmptyState className="mb-6" icon="calendar" title="Nobody is marked as carrying" body="Log a breeding on a mother's Family tab and she shows here." action={{ label: "Open your stock list", href: "/stock" }} />
        : groups.map((g) => <BirthsDue key={g.title} title={g.title} rows={g.rows} animals={byId} today={today} />)}
      <BirthsPast rows={past} animals={byId} />
    </>
  );
}
