import { Button, EmptyState } from "@core/ui";
import { Field, TextInput } from "@/components/care/fields";
import { PrintButton } from "@/components/producer/print-button";
import { barnView, type Asked } from "../data/barn";
import { makeReport } from "../data/reports";
import type { Report } from "../domain/csv";
import { reportAsk } from "../domain/report-ask";
import { dayLimits, pickDay } from "../domain/day-summary";
import { REPORTS } from "../domain/reports";
import { BarnFrame } from "./barn-frame";
import { DaySummary } from "./day-summary";
import { FilterLinks } from "./filter-links";
import { Part } from "./panel";

function Table({ report, label }: { report: Report; label: string }) {
  return (
    <div className="overflow-x-auto rounded-[16px] border border-line bg-card" tabIndex={0} role="region" aria-label={`${label}, scrolls sideways`}>
      <table className="w-full min-w-[640px] text-left" aria-label={label}>
        <thead><tr className="border-b border-line text-[14.5px] text-muted">{report.columns.map((c) => <th key={c} scope="col" className="p-3">{c}</th>)}</tr></thead>
        <tbody>{report.rows.map((r, i) => <tr key={i} className="border-b border-line last:border-0">{r.map((cell, k) => <td key={k} className="num p-3 align-top">{cell}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** The "One day" choice: a date box and that day in lines. */
function OneDay({ barn, day, today, tz }: { barn: string; day: string; today: string; tz: string }) {
  const { first, last } = dayLimits(today);
  return (
    <>
      <form action="/barn/reports" className="flex flex-wrap items-end gap-3 print:hidden">
        <input type="hidden" name="report" value="day" />
        <Field label="Day" htmlFor="rep-day"><TextInput id="rep-day" name="day" type="date" defaultValue={day} min={first} max={last} /></Field>
        <Button type="submit">Show</Button>
      </form>
      <DaySummary barn={barn} day={day} tz={tz} manage full />
    </>
  );
}

export async function ReportsPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  const { report: asked, from, to } = reportAsk(view.sp, view.today);
  const mine = REPORTS.filter((r) => r.need === "any" || view.can[r.need]);
  const about = mine.find((r) => r.key === asked.key) ?? mine[0];
  const oneDay = view.can.manage && view.sp.report === "day";
  const made = !oneDay && view.barn && about ? await makeReport(about.key, { barn: view.barn.barn_id, from, to, tz: view.tz, today: view.today }) : null;
  const span = `from=${from}&to=${to}`;
  return (
    <BarnFrame view={view} screen="reports" action={<PrintButton />}>
      {about && view.barn && (
        <div className="grid gap-5">
          <div className="grid gap-4 print:hidden">
            <FilterLinks label="Which report" items={[...mine, ...(view.can.manage ? [{ key: "day", label: "One day" }, { key: "hours", label: "Hours" }] : [])]} current={oneDay ? "day" : about.key} href={(k) => (k === "hours" ? "/barn/team?tab=hours" : `/barn/reports?report=${k}&${span}`)} />
            {!oneDay && about.dated && (
              <form action="/barn/reports" className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="report" value={about.key} />
                <Field label="From" htmlFor="rep-from"><TextInput id="rep-from" name="from" type="date" defaultValue={from} max={view.today} /></Field>
                <Field label="Until" htmlFor="rep-to"><TextInput id="rep-to" name="to" type="date" defaultValue={to} /></Field>
                <Button type="submit">Show</Button>
              </form>
            )}
          </div>
          {oneDay && <OneDay barn={view.barn.barn_id} day={pickDay(view.sp.day, view.today)} today={view.today} tz={view.tz} />}
          {made && <Part title={about.label} about={`${about.about} ${made.total ?? ""}`}
            action={made.rows.length > 0 && <a href={`/api/barn/report?report=${about.key}&${span}`} download className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-line bg-card px-4 font-semibold no-underline print:hidden">Download (CSV)</a>}>
            {made.rows.length ? <Table report={made} label={about.label} /> : <EmptyState icon="doc" title="Nothing in these days" body="Pick other days, or another report." />}
          </Part>}
        </div>
      )}
    </BarnFrame>
  );
}
