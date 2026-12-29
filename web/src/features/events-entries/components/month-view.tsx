import Link from "next/link";
import { buttonClass } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import type { Found } from "../data/find";
import { covers, monthName, monthOf, monthWeeks, plusMonths } from "../domain/days";
import { finderHref, type Filters } from "../domain/filters";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const SHOWN = 2;
const DAY_AT = "2027-01-".length;

/** A month of events. On a phone each day shows how many; tapping it lists that day underneath. */
export function MonthView({ rows, month, today, day, f }: { rows: Found[]; month: string; today: string; day: string; f: Filters }) {
  const link = (more: Record<string, string>) => finderHref(f, { view: "month", month, ...more });
  return (
    <section aria-labelledby="month-h" className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="month-h" className="mr-auto">{monthName(month)}</h2>
        <Link href={link({ month: plusMonths(month, -1) })} className={buttonClass("secondary", "sm")}><span aria-hidden="true">‹</span>{monthName(plusMonths(month, -1), false)}</Link>
        <Link href={link({ month: plusMonths(month, 1) })} className={buttonClass("secondary", "sm")}>{monthName(plusMonths(month, 1), false)}<span aria-hidden="true">›</span></Link>
      </div>
      <table className="w-full table-fixed border-separate border-spacing-1">
        <caption className="sr-only">Events in {monthName(month)}</caption>
        <thead><tr>{DAYS.map((d) => <th key={d} scope="col" className="pb-1 text-[13.5px] font-semibold text-muted">{d}</th>)}</tr></thead>
        <tbody>
          {monthWeeks(month).map((week) => (
            <tr key={week[0]}>
              {week.map((d) => {
                const on = rows.filter((e) => covers(e, d));
                const inMonth = monthOf(d) === month;
                return (
                  <td key={d} className="p-0 align-top">
                    <Link href={`${link({ day: d })}#day`} scroll={false} aria-current={d === day ? "date" : undefined}
                      className={cx("grid min-h-14 content-start gap-1 rounded-[10px] border p-1.5 no-underline hover:bg-soft md:min-h-28", d === day ? "border-teal bg-teal-soft" : inMonth ? "border-line bg-card" : "border-transparent bg-side")}>
                      <span className={cx("text-[14px] num", d === today && "font-bold text-teal-dark underline")}>{Number(d.slice(DAY_AT))}</span>
                      {on.length > 0 && <span className="text-[13.5px] font-bold md:hidden">{on.length}<span className="sr-only"> {on.length === 1 ? "event" : "events"}</span></span>}
                      <span className="hidden gap-1 md:grid">
                        {on.slice(0, SHOWN).map((e) => <span key={e.id} className={cx("truncate rounded-[6px] px-1.5 text-[13px]", e.entered || e.saved ? "bg-gold-soft font-semibold" : "bg-side")}>{e.name}</span>)}
                        {on.length > SHOWN && <span className="text-[13px] text-muted">{on.length - SHOWN} more</span>}
                      </span>
                    </Link>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
