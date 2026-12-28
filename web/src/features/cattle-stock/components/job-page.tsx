import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { addDays, todayIn } from "@/lib/care-dates";
import { removeJobAction } from "../actions/remove-job";
import { READ } from "../config/limits";
import { rightsTo, stockBarns } from "../data/barns";
import { jobFile, nearEvents } from "../data/jobs";
import { stockLists, stockNumbers } from "../data/rules";
import { allAnimals, allHerds, herdMembers, useSince as runsSince } from "../data/stock";
import { herdOptions } from "../domain/counts";
import { animalLine, pickRows } from "../domain/pick";
import { byTag } from "../domain/words";
import { JobAdd } from "./job-add";
import { JobAnimals, type OnJob } from "./job-animals";
import { JobBillCard } from "./job-bill";
import { JobFacts } from "./job-facts";
import { JobForm } from "./job-form";
import { JobRuns } from "./job-runs";
import { JobWarnings } from "./job-warnings";
import { headCounts } from "./job-words";
import { StockForm } from "./stock-form";

export const jobMetadata: Metadata = { title: "Stock job" };
const Section = ({ title, children }: { title: string; children: ReactNode }) => <section className="mt-6"><h2 className="mb-2 text-[19px]">{title}</h2>{children}</section>;

// One stock job: who goes, what is loaded and back, runs, the bill and changes.
export async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const today = todayIn(await getTz());
  const [file, animals, barns, herds, members, use, n, on, { lists }] = await Promise.all([jobFile(id), allAnimals(), stockBarns(), allHerds(), herdMembers(), runsSince(addDays(today, -READ.days)), stockNumbers(), readLiveFlag("stock_jobs"), stockLists()]);
  if (!file.job && !file.failed) notFound();
  if (!file.job || file.failed || animals.failed) return <><PageHeader title="Stock job" /><ErrorState title="This job can't be read right now" body="Nothing is lost. Try again in a minute." /></>;
  const job = file.job, rights = await rightsTo(job, barns);
  const events = on && rights.edit ? await nearEvents(today, n.stock_event_days) : { rows: [], failed: false };
  const byId = new Map(animals.rows.map((a) => [a.id, a]));
  const list: OnJob[] = file.animals.map((row) => { const animal = byId.get(row.stock_id); return { row, animal, tag: animal?.tag ?? "not listed", line: animal ? animalLine(animal, today) : "" }; }).sort(byTag);
  const listed = new Set(list.map((x) => x.row.stock_id));
  const theirs = animals.rows.filter((a) => a.owner_id === job.owner_id);
  const loaded = list.filter((x) => x.row.loaded_at), went = loaded.length ? loaded : list;
  const counts = headCounts(file.animals);
  return (
    <>
      <PageHeader title={job.name} action={<ButtonLink href={`/print/stock?job=${job.id}`} icon="doc">Print the load list</ButtonLink>}>
        <p className="mt-1"><ButtonLink href="/stock/jobs" variant="ghost" size="sm" icon="chevronLeft">All stock jobs</ButtonLink></p>
      </PageHeader>
      <JobFacts job={job} {...counts} />
      <JobWarnings list={list} use={use} today={today} rules={n.rest} />
      <Section title="Animals on this job">
        {list.length ? <JobAnimals jobId={job.id} list={list} /> : <EmptyState title="Nobody is on this job yet" body={rights.edit && on ? "Put animals on it below." : "No animals have been put on it."} />}
      </Section>
      {rights.edit && on && (
        <Section title="Add or take off">
          <JobAdd jobId={job.id} rows={pickRows(theirs.filter((a) => !listed.has(a.id)), today)} herds={herds.failed || members.failed ? [] : herdOptions(herds.rows.filter((h) => h.owner_id === job.owner_id), members.rows, theirs)}
            onJob={list.map((x) => ({ id: x.row.stock_id, tag: x.tag, line: x.line }))} />
        </Section>
      )}
      <Section title="Runs at this job"><JobRuns jobId={job.id} today={today} ids={went.map((x) => x.row.stock_id)} use={file.use} tags={new Map(animals.rows.map((a) => [a.id, a.tag]))} /></Section>
      {rights.money && <Section title="Bill">{file.bill ? <JobBillCard bill={file.bill} head={list.length} runs={file.use.reduce((s, u) => s + u.runs, 0)} /> : <Card><p className="text-muted">No price is kept on this job.</p></Card>}</Section>}
      {rights.edit && (
        <Section title="Changes">
          <Card className="grid gap-4">
            {on && (
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Change the job</summary>
                <div className="mt-2"><JobForm job={job} bill={file.bill} events={events.rows} uses={lists.use} barns={rights.mine ? barns : barns.filter((b) => b.id === job.barn_id)} money={rights.money} /></div>
              </details>
            )}
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Remove this job</summary>
              <p className="mb-2 text-muted">This takes the job and its price off your list and off the calendar. Your animals and their runs stay.</p>
              <StockForm action={removeJobAction} submit="Remove this job" confirm="Yes, remove it" icon="trash" variant="danger" hidden={{ job: job.id }} />
            </details>
          </Card>
        </Section>
      )}
    </>
  );
}
