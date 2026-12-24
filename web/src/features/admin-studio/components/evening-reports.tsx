import Link from "next/link";
import { dollars, eveningRows, type EveningReport } from "../domain/evening-rows";

const cell = "border-t border-line px-3 py-2.5";
const dayWords = (d: string) => new Date(d).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });

function Report({ r, open }: { r: EveningReport; open: boolean }) {
  const rows = eveningRows(r);
  const w = r.body.waiting;
  return (
    <details open={open} className="rounded-[14px] border border-line bg-card">
      <summary className="flex min-h-14 cursor-pointer items-center px-4 font-semibold">{dayWords(r.report_day)}</summary>
      {rows.length === 0 ? <p className="px-4 pb-4 text-muted">This report has no numbers.</p> : (
        <div className="grid gap-3 pb-4">
          <table className="w-full text-left text-[15px]">
            <caption className="sr-only">Numbers for {dayWords(r.report_day)}</caption>
            <thead className="text-[14px] text-muted"><tr><th scope="col" className="px-3 py-2">What</th><th scope="col" className="px-3 py-2">Today</th><th scope="col" className="px-3 py-2">Last 7 days</th></tr></thead>
            <tbody>{rows.map((x) => <tr key={x.label}><th scope="row" className={`${cell} font-normal`}>{x.label}</th><td className={`${cell} tabular-nums`}>{x.today}</td><td className={`${cell} tabular-nums`}>{x.week}</td></tr>)}</tbody>
          </table>
          {r.body.plan_month_cents !== undefined && <p className="px-3 text-[15px]">Plans bring in {dollars(r.body.plan_month_cents)} a month now.</p>}
          {w && <p className="px-3 text-[15px] leading-8">Waiting for someone: <Link href="/admin/reports">{w.reports} reports</Link>, <Link href="/admin/support">{w.tickets} support messages</Link>, <Link href="/admin/dlq">{w.failed_jobs} failed jobs</Link>.</p>}
        </div>
      )}
    </details>
  );
}

/** Each evening's numbers, newest first and open. */
export function EveningReports({ state, rows }: { state: string; rows: EveningReport[] }) {
  if (state === "error") return <p role="alert" className="error-box mt-4">The reports didn&rsquo;t load. Reload the page to try again.</p>;
  if (rows.length === 0) return <p className="mt-4 text-muted">No report yet. The first one is made this evening, at the hour set in Settings.</p>;
  return <div className="mt-4 grid gap-3">{rows.map((r, i) => <Report key={r.report_day} r={r} open={i === 0} />)}</div>;
}
