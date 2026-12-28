import type { Metadata } from "next";
import Link from "next/link";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { stockBarns } from "../data/barns";
import { allJobs, jobAnimals, nearEvents } from "../data/jobs";
import { stockLists, stockNumbers } from "../data/rules";
import { allAnimals } from "../data/stock";
import { animalName } from "../domain/words";
import { JobForm } from "./job-form";
import { JobList } from "./job-list";
import { clashes, jobDates, splitJobs } from "./job-words";
import { StockNav } from "./stock-nav";

export const jobsMetadata: Metadata = { title: "Stock jobs" };

// The stock contractor's board: what is out, what is coming and what is done.
export async function JobsPage() {
  const today = todayIn(await getTz());
  const [jobs, rows, animals, barns, on, { lists }, n] = await Promise.all([allJobs(), jobAnimals(), allAnimals(), stockBarns(), readLiveFlag("stock_jobs"), stockLists(), stockNumbers()]);
  const events = on ? await nearEvents(today, n.stock_event_days) : { rows: [], failed: false };
  const head = <><PageHeader title="Stock jobs" sub="Where your stock is going, how many head, and what is back." /><StockNav current="jobs" jobs={on} /></>;
  if (jobs.failed || rows.failed || animals.failed) return <>{head}<ErrorState title="Your jobs can't be read right now" body="Nothing is lost. Try again in a minute." /></>;
  const groups = splitJobs(jobs.rows, today), double = clashes(jobs.rows, rows.rows, today);
  const byId = new Map(animals.rows.map((a) => [a.id, a]));
  return (
    <>
      {head}
      {double.length > 0 && (
        <div className="mb-5 grid gap-1 rounded-[12px] border border-gold-line bg-gold-soft p-4 text-gold-ink">
          <h2 className="flex items-center gap-2 text-[17px]"><Icon name="alert" />Booked twice on the same days</h2>
          <ul className="grid gap-1">
            {double.map((c) => {
              const a = byId.get(c.stockId);
              return (
                <li key={`${c.stockId}-${c.first.id}-${c.second.id}`} className="long-text">
                  {a ? animalName(a) : "One animal"} is on <Link href={`/stock/jobs/${c.first.id}`} className="underline">{c.first.name}</Link> ({jobDates(c.first)}) and on <Link href={`/stock/jobs/${c.second.id}`} className="underline">{c.second.name}</Link> ({jobDates(c.second)}).
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {jobs.rows.length === 0 && <EmptyState icon="calendar" className="mb-6" title="No stock jobs yet" body={on ? "Plan the first one below." : "New stock jobs are switched off right now."} />}
      <JobList title="Out now" jobs={groups.now} rows={rows.rows} />
      <JobList title="Coming up" jobs={groups.soon} rows={rows.rows} />
      <JobList title="Past" jobs={groups.past} rows={rows.rows} />
      {on && (
        <section>
          <h2 className="mb-2 text-[19px]">Plan a new job</h2>
          {events.failed && <p className="mb-2 text-muted">Events on HorseGPT can&apos;t be read right now. You can still type a name.</p>}
          <Card><JobForm events={events.rows} uses={lists.use} barns={barns} money /></Card>
        </section>
      )}
    </>
  );
}
