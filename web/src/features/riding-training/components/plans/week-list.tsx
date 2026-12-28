import { Badge } from "@core/ui/badge";
import { longDate } from "@/lib/care-dates";
import { itemDay, type PlanItem } from "../../domain/plan-items";
import type { ItemState } from "../../domain/plan-progress";
import { ymdAdd } from "../../domain/ride-words";
import { WEEKDAYS } from "../../domain/weekdays";
import { CheckIn } from "./check-in";

export type ShownItem = PlanItem & { title: string; how: string | null };

/** The seven days of one week of a plan. */
export function WeekList({ planId, week, monday, today, items, states, mine }: {
  planId: string; week: number; monday: string; today: string; items: ShownItem[]; states: ItemState[]; mine: boolean;
}) {
  return (
    <ul className="grid gap-2" aria-label="This week's plan">
      {WEEKDAYS.map((day, d) => {
        const date = ymdAdd(monday, d);
        const its = items.map((it, i) => ({ it, i })).filter((x) => itemDay(x.it.day) === d);
        return (
          <li key={day} className={`grid gap-2 rounded-[14px] border p-3 ${date === today ? "border-teal bg-teal-soft" : "border-line bg-card"}`}>
            <p className="font-semibold">{day}, {longDate(date)}{date === today && <span className="sr-only"> (today)</span>}{date === today && <Badge tone="teal" className="ml-2">Today</Badge>}</p>
            {its.length === 0 ? <p className="text-[15px] text-muted">Day off</p> : its.map(({ it, i }) => (
              <div key={`${week}-${i}`} className="grid gap-2 border-t border-line pt-2 first:border-0 first:pt-0">
                <div className="min-w-0">
                  <p className="font-semibold long-text">{it.title}{it.minutes ? <span className="font-normal text-muted"> · {it.minutes} min</span> : null}</p>
                  {it.how && <p className="text-[15px] text-muted">{it.how}</p>}
                  {it.note && <p className="text-[15px] long-text">{it.note}</p>}
                </div>
                {mine && date <= today && <CheckIn at={{ planId, week, item: i }} state={states[i] ?? { status: null, checked: false }} label={`${it.title} on ${day}`} />}
              </div>
            ))}
          </li>
        );
      })}
    </ul>
  );
}
