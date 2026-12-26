import { Badge, EmptyState, ErrorState } from "@core/ui";
import { addDays } from "@/lib/care-dates";
import { barnView, type Asked } from "../data/barn";
import { optionsFor } from "../data/options";
import { barnRows } from "../data/rows";
import { labelOf } from "../domain/lists";
import { amount, clock, count, dayWords, dots } from "../domain/say";
import type { Options } from "../domain/spec";
import { BarnFrame } from "./barn-frame";
import { FormButton } from "./form-button";
import { Part, Quiet, Row, Rows } from "./panel";

type Job = { id: string; place_id: string; job_key: string; on_date: string; at_time: string | null; hours: number | null; user_id: string | null; equipment_id: string | null; note: string | null; cutting: number | null; bales: number | null; done_at: string | null };
const COLUMNS = "id,place_id,job_key,on_date,at_time,hours,user_id,equipment_id,note,cutting,bales,done_at";
const YEAR_DAYS = 365;
const YEAR = "2026".length;

function JobRow({ job: j, barn, options, today, edit }: { job: Job; barn: string; options: Options; today: string; edit: boolean }) {
  const field = labelOf(options.places, j.place_id), job = labelOf(options.fieldJobs, j.job_key);
  const name = (list: "people" | "tools", id: string | null) => options[list]?.find((o) => o.value === id)?.label;
  return (
    <Row label={`${job}, ${field}`} title={`${job}: ${field}`} more={dots(`${dayWords(j.on_date, today)}${j.at_time ? ` at ${clock(j.at_time)}` : ""}`, j.hours && count(Number(j.hours), "hour"), j.cutting && `cutting ${j.cutting}`, name("people", j.user_id), name("tools", j.equipment_id), j.note)}
      side={j.done_at ? <Badge tone="ok">{j.bales ? `${amount(Number(j.bales))} bales` : "Done"}</Badge> : edit && (
        <>
          <FormButton form="fieldDone" barn={barn} options={options} carry={{ job: j.id }} label="Done" variant="primary" icon="check" aria={`Done: ${job}, ${field}`} />
          <FormButton form="fieldJob" barn={barn} options={options} values={j} label="Change" variant="ghost" aria={`Change ${job}, ${field}`} />
        </>
      )} />
  );
}

/** Bales this year for each field and cutting. */
function yearly(jobs: readonly Job[], today: string) {
  const sums = new Map<string, number>();
  for (const j of jobs) if (j.bales && j.on_date.slice(0, YEAR) === today.slice(0, YEAR)) sums.set(j.place_id, (sums.get(j.place_id) ?? 0) + Number(j.bales));
  return [...sums];
}

async function Body({ barn, today, edit }: { barn: string; today: string; edit: boolean }) {
  const [jobs, options] = await Promise.all([barnRows<Job>("field_jobs", COLUMNS, barn, { order: "on_date", from: { on_date: addDays(today, -YEAR_DAYS) } }), optionsFor(barn, ["places", "fieldJobs", "people", "tools", "stock"])]);
  if (jobs.state === "error") return <ErrorState title="The field work didn't load." body="Reload the page to try again." />;
  const open = jobs.rows.filter((j) => !j.done_at), done = jobs.rows.filter((j) => j.done_at).reverse(), bales = yearly(jobs.rows, today);
  if (!options.places.length) return <EmptyState icon="map" title="Add a field first" body="Field work belongs to a hay field or a pasture." action={{ label: "Add a field", href: "/barn/places" }} />;
  return (
    <div className="grid gap-6">
      {edit && <div><FormButton form="fieldJob" barn={barn} options={options} values={{ on_date: today }} label="Plan field work" variant="primary" size="md" icon="plus" className="max-md:w-full" /></div>}
      <Part title="Coming up">{open.length ? <Rows label="Coming up">{open.map((j) => <JobRow key={j.id} job={j} barn={barn} options={options} today={today} edit={edit} />)}</Rows> : <Quiet>Nothing planned.</Quiet>}</Part>
      {bales.length > 0 && <Part title="Bales this year"><Rows label="Bales this year">{bales.map(([id, n]) => <Row key={id} title={labelOf(options.places, id)} side={<span className="num text-[20px] font-bold">{amount(n)}</span>} />)}</Rows></Part>}
      {done.length > 0 && <Part title="Done"><Rows label="Done">{done.map((j) => <JobRow key={j.id} job={j} barn={barn} options={options} today={today} edit={edit} />)}</Rows></Part>}
    </div>
  );
}

export async function FieldsPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  return <BarnFrame view={view} screen="fields">{view.barn && <Body barn={view.barn.barn_id} today={view.today} edit={view.can.edit} />}</BarnFrame>;
}
