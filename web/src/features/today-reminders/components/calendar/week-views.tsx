import Link from "next/link";
import { cx } from "@core/ui/cx";
import { addDays, dayTitle, weekdayShort } from "@/lib/care-dates";
import type { Occurrence } from "../../data/calendar-types";
import { DAY_SLICE, WEEK_DAYS } from "./grid-sizes";
import { ItemChip } from "./item-chip";

export function WeekGrid({ start, today, on, names, tz }: { start: string; today: string; on: (d: string) => Occurrence[]; names: Map<string, string>; tz: string }) {
  const days = Array.from({ length: WEEK_DAYS }, (_, i) => addDays(start, i));
  return (
    <ol className="grid grid-cols-7 overflow-hidden rounded-[16px] border border-line bg-card">
      {days.map((x) => (
        <li key={x} className="min-h-[420px] border-l border-line first:border-l-0">
          <h2 className={cx("border-b border-line bg-side px-2.5 py-2 text-[14px] font-semibold", x === today ? "text-teal-dark" : "text-muted")}>
            <Link href={`/calendar?view=day&d=${x}`} className="text-inherit no-underline hover:underline">{weekdayShort(x)} <span className={cx("num", x === today && "rounded-[6px] bg-teal px-1.5 text-white")}>{Number(x.slice(DAY_SLICE))}</span></Link>{x === today && <span className="sr-only"> (today)</span>}
          </h2>
          <ul className="grid grid-cols-1 gap-1 p-1.5">
            {on(x).map((o) => <ItemChip key={`${o.id}:${o.occursAt}`} o={o} names={names} tz={tz} />)}
          </ul>
        </li>
      ))}
    </ol>
  );
}

/** Phone: seven days to tap, with how much is on each. */
export function WeekStrip({ start, sel, today, count, href }: { start: string; sel: string; today: string; count: (d: string) => number; href: (d: string) => string }) {
  return (
    <nav aria-label="Pick a day">
      <ul className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: WEEK_DAYS }, (_, i) => addDays(start, i)).map((x) => {
          const n = count(x);
          const on = x === sel;
          return (
            <li key={x}>
              <Link href={href(x)} aria-current={on ? "date" : undefined}
                className={cx("grid min-h-16 place-items-center rounded-[14px] border-[1.5px] py-1.5 text-center leading-tight no-underline",
                  on ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink")}>
                <span className="text-[13.5px]">{weekdayShort(x)}</span>
                <span className="num text-[19px] font-bold">{Number(x.slice(DAY_SLICE))}</span>
                <span className="text-[12.5px]">{n ? `${n} ${n === 1 ? "item" : "items"}` : x === today ? "today" : " "}</span>
                <span className="sr-only">{dayTitle(x)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
