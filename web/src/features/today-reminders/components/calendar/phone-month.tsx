import Link from "next/link";
import { cx } from "@core/ui/cx";
import { dayTitle, weekdayShort } from "@/lib/care-dates";
import { DAY_SLICE, MONTH_SLICE, WEEK_DAYS } from "./grid-sizes";
import { monthDays } from "./month-days";

const DOTS = 3;

/** Phone: the whole month to tap, with a dot for each thing on a day. */
export function PhoneMonth({ start, month, sel, today, count, href }: { start: string; month: string; sel: string; today: string; count: (d: string) => number; href: (d: string) => string }) {
  const days = monthDays(start, month);
  return (
    <nav aria-label="Pick a day" className="rounded-[16px] border border-line bg-card p-2">
      <div aria-hidden="true" className="grid grid-cols-7 pb-1 text-center text-[13px] font-semibold text-muted">
        {days.slice(0, WEEK_DAYS).map((x) => <span key={x}>{weekdayShort(x)}</span>)}
      </div>
      <ul className="grid grid-cols-7 gap-0.5">
        {days.map((x) => {
          const n = count(x), on = x === sel;
          return (
            <li key={x}>
              <Link href={href(x)} aria-current={on ? "date" : undefined}
                className={cx("flex min-h-12 flex-col items-center justify-center gap-1 rounded-[12px] no-underline",
                  on ? "bg-ink text-white hover:text-white" : x.slice(0, MONTH_SLICE) === month ? "text-ink hover:bg-soft hover:text-ink" : "text-muted hover:bg-soft",
                  x === today && !on && "font-bold text-teal-dark ring-[1.5px] ring-teal ring-inset")}>
                <span className="num text-[17px] leading-none font-semibold" aria-hidden="true">{Number(x.slice(DAY_SLICE))}</span>
                <span className="flex h-1.5 gap-0.5" aria-hidden="true">{Array.from({ length: Math.min(n, DOTS) }, (_, i) => <span key={i} className={cx("size-1.5 rounded-full", on ? "bg-gold" : "bg-teal")} />)}</span>
                <span className="sr-only">{dayTitle(x)}{x === today && ", today"}{n > 0 && `, ${n} ${n === 1 ? "item" : "items"}`}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
