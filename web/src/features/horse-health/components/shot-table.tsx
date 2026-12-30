import { longDate } from "@/lib/care-dates";
import { kindLabel, type CareKind } from "@/lib/care-kinds";
import type { CareRecord } from "@/lib/data/care";
import type { Occurrence } from "@/lib/data/calendar";
import { positivesFirst } from "@/lib/coggins-plain";
import { cogginsEndDate, cogginsLastDay, isNegative, isPositive, isWaiting } from "@/lib/vaccines";
import type { HealthNumbers } from "../data/numbers";
import { soonDaysFor } from "../domain/due-days";
import { latestShots } from "../domain/latest-shots";
import { DueWord } from "./due-word";

type Row = { r: CareRecord; label: string; nextOn: string | null; soonDays: number };

/** The latest of each shot and test: when it was given, when the next is due, and a status word. */
export function ShotTable({ records, due, today, kinds, numbers }: { records: CareRecord[]; due: Occurrence[]; today: string; kinds: CareKind[]; numbers: HealthNumbers }) {
  const rows: Row[] = latestShots(positivesFirst(records, (r) => r.date, (r) => (r.kind === "coggins" ? r.details.result : null))).map((r) => {
    const label = r.kind === "vaccine" ? r.details.product ?? r.title : kindLabel(r.kind, kinds);
    const next = due.find((o) => o.sourceId === r.id) ?? due.find((o) => o.kind === r.kind && o.title.toLowerCase().startsWith(label.toLowerCase()));
    const said = next?.on ?? r.nextDueOn ?? r.expiresOn ?? null;
    const last = r.kind === "coggins" && isNegative(r.details.result) ? cogginsLastDay(r.date, cogginsEndDate(r.expiresOn, r.nextDueOn), numbers.daysheet_coggins_months) : null;
    return { r, label, nextOn: last && (!said || last < said) ? last : said, soonDays: soonDaysFor(r.kind, numbers) };
  });
  if (!rows.length) return null;
  const word = (x: Row) => (x.r.kind === "coggins" && isPositive(x.r.details.result) ? <span className="font-semibold text-error">Positive</span>
    : x.r.kind === "coggins" && isWaiting(x.r.details.result) ? <span className="font-semibold">At the lab</span>
    : x.r.kind === "coggins" && !isNegative(x.r.details.result) ? <span className="font-semibold">No negative result</span> : <DueWord on={x.nextOn} today={today} soonDays={x.soonDays} />);
  return (
    <div className="overflow-hidden rounded-[16px] border border-line bg-card">
      <table className="hidden w-full text-left md:table">
        <caption className="sr-only">Vaccines and tests, latest of each</caption>
        <thead className="bg-side text-[14.5px] text-muted">
          <tr>{["Shot or test", "Last given", "Next due", "Status"].map((h) => <th key={h} scope="col" className="px-4 py-3 font-semibold">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.r.id} className="border-t border-line">
              <th scope="row" className="px-4 py-3.5 font-semibold long-text">{x.label}{x.r.details.approx && <span className="block text-[13.5px] font-normal text-muted">Date is about right</span>}</th>
              <td className="px-4 py-3.5">{longDate(x.r.date)}</td>
              <td className="px-4 py-3.5">{x.nextOn ? longDate(x.nextOn) : "Not set"}</td>
              <td className="px-4 py-3.5">{word(x)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="md:hidden">
        {rows.map((x) => (
          <li key={x.r.id} className="grid gap-1 border-b border-line px-4 py-3 last:border-b-0">
            <div className="flex items-center gap-2"><p className="flex-1 font-semibold long-text">{x.label}</p>{word(x)}</div>
            <p className="text-[15px] text-muted">Given {longDate(x.r.date)}{x.r.details.approx ? " (about)" : ""}. Next {x.nextOn ? longDate(x.nextOn) : "not set"}.</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
