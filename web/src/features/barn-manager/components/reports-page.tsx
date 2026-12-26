import { Button, EmptyState } from "@core/ui";
import { Field, TextInput } from "@/components/care/fields";
import { PrintButton } from "@/components/producer/print-button";
import { barnView, type Asked } from "../data/barn";
import { makeReport } from "../data/reports";
import type { Report } from "../domain/csv";
import { reportAsk } from "../domain/report-ask";
import { REPORTS } from "../domain/reports";
import { BarnFrame } from "./barn-frame";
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

export async function ReportsPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  const { report: asked, from, to } = reportAsk(view.sp, view.today);
  const mine = REPORTS.filter((r) => r.need === "any" || view.can[r.need]);
  const about = mine.find((r) => r.key === asked.key) ?? mine[0];
  const made = view.barn && about ? await makeReport(about.key, { barn: view.barn.barn_id, from, to, tz: view.tz, today: view.today }) : null;
  const span = `from=${from}&to=${to}`;
  return (
    <BarnFrame view={view} screen="reports" action={<PrintButton />}>
      {about && made && (
        <div className="grid gap-5">
          <div className="grid gap-4 print:hidden">
            <FilterLinks label="Which report" items={[...mine, ...(view.can.manage ? [{ key: "hours", label: "Hours" }] : [])]} current={about.key} href={(k) => (k === "hours" ? "/barn/team?tab=hours" : `/barn/reports?report=${k}&${span}`)} />
            {about.dated && (
              <form action="/barn/reports" className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="report" value={about.key} />
                <Field label="From" htmlFor="rep-from"><TextInput id="rep-from" name="from" type="date" defaultValue={from} max={view.today} /></Field>
                <Field label="Until" htmlFor="rep-to"><TextInput id="rep-to" name="to" type="date" defaultValue={to} /></Field>
                <Button type="submit">Show</Button>
              </form>
            )}
          </div>
          <Part title={about.label} about={`${about.about} ${made.total ?? ""}`}
            action={made.rows.length > 0 && <a href={`/api/barn/report?report=${about.key}&${span}`} download className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-line bg-card px-4 font-semibold no-underline print:hidden">Download (CSV)</a>}>
            {made.rows.length ? <Table report={made} label={about.label} /> : <EmptyState icon="doc" title="Nothing in these days" body="Pick other days, or another report." />}
          </Part>
        </div>
      )}
    </BarnFrame>
  );
}
