import Link from "next/link";
import { cx } from "@core/ui/cx";
import { dayShort, dayTitle, monthTitle, weekdayShort } from "@/lib/care-dates";
import type { Occurrence } from "../../data/calendar-types";
import { DAY_SLICE, MONTH_SLICE, WEEK_DAYS } from "./grid-sizes";
import { monthDays } from "./month-days";
import { ItemChip } from "./item-chip";

export function MonthGrid({ start, month, today, on, names, more, perCell }: {
  start: string; month: string; today: string; on: (d: string) => Occurrence[]; names: Map<string, string>; more: (d: string) => string; perCell: number;
}) {
  const days = monthDays(start, month);
  const weeks = Array.from({ length: days.length / WEEK_DAYS }, (_, w) => days.slice(w * WEEK_DAYS, w * WEEK_DAYS + WEEK_DAYS));
  return (
    <div className="overflow-hidden rounded-[16px] border border-line bg-card">
      <table className="w-full table-fixed border-collapse">
        <caption className="sr-only">{monthTitle(month + "-01")}</caption>
        <thead className="bg-side">
          <tr>{days.slice(0, WEEK_DAYS).map((x) => <th key={x} scope="col" className="px-2.5 py-2 text-left text-[14px] font-semibold text-muted">{weekdayShort(x)}</th>)}</tr>
        </thead>
        <tbody>
          {weeks.map((w) => (
            <tr key={w[0]}>
              {w.map((x) => {
                const items = on(x);
                const out = x.slice(0, MONTH_SLICE) !== month;
                const isToday = x === today;
                return (
                  <td key={x} className="h-[124px] border-l border-t border-line p-1.5 align-top first:border-l-0">
                    <p className={cx("mb-1 px-1 text-[14px] font-semibold num", out && "font-normal text-muted")}>
                      <Link href={more(x)} className="text-ink no-underline hover:underline" aria-label={`Open ${dayTitle(x)}`}>
                      {isToday ? <span className="inline-grid h-6 min-w-7 place-items-center rounded-[8px] bg-teal px-1.5 text-white">{Number(x.slice(DAY_SLICE))}</span> : Number(x.slice(DAY_SLICE))}
                      </Link>
                      <span className="sr-only">{isToday ? ", today" : ""}{`, ${dayTitle(x)}`}{items.length ? `, ${items.length} ${items.length === 1 ? "item" : "items"}` : ""}</span>
                    </p>
                    {items.length > 0 && (
                      <ul className="grid grid-cols-1 gap-1">
                        {items.slice(0, perCell).map((o) => <ItemChip key={`${o.id}:${o.occursAt}`} o={o} names={names} />)}
                      </ul>
                    )}
                    {items.length > perCell && (
                      <Link href={more(x)} className="mt-1 inline-flex min-h-6 px-1 text-[13px] font-semibold">+{items.length - perCell} more<span className="sr-only"> on {dayShort(x)}</span></Link>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
