import Link from "next/link";
import { closeItemAction } from "../actions/close-item";
import { buttonClass } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { dayShort, dueWords, timeIn } from "@/lib/care-dates";
import type { Occurrence } from "../data/calendar-types";
import { DAYSHEET_DEFAULTS } from "../config/daysheet-defaults";
import { AreaTag } from "@/components/care/area-icon";
import { quietWords, type Shots } from "../domain/horse-shots";

export type HorseNames = Map<string, string>;

export function whoFor(o: Occurrence, names: HorseNames) {
  if (!o.animalIds.length) return "All horses";
  const nm = o.animalIds.map((id) => names.get(id) ?? "A horse no longer on your list");
  const WHO_SHORT = 3;
  const WHO_KEEP = 2;
  return nm.length > WHO_SHORT ? `${nm.slice(0, WHO_KEEP).join(", ")} and ${nm.length - WHO_KEEP} more` : nm.join(", ");
}

// Rows of calendar items (due today, this week, overdue): when, area tag (icon + word + color), what, which horse,
// and Done (writes the record) or Open.
export function DueList({ items, names, tz, today, mode, max = DAYSHEET_DEFAULTS.dueListCap, label }: {
  items: Occurrence[]; names: HorseNames; tz: string; today: string; mode: "time" | "day"; max?: number; label: string;
}) {
  const shown = items.slice(0, max);
  return (
    <>
      <ul aria-label={label} className="overflow-hidden rounded-[16px] border border-line bg-card">
        {shown.map((o) => {
          const overdue = o.on < today;
          const canClose = o.next && o.on <= today;
          const when = mode === "time" ? (o.allDay ? "All day" : timeIn(o.startsAt, tz)) : dayShort(o.on);
          return (
            <li key={`${o.id}:${o.on}`} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 border-b border-line px-4 py-3 last:border-b-0 md:grid-cols-[150px_auto_1fr_auto] md:px-4">
              <div className="col-start-1 row-start-1 flex flex-wrap items-center gap-x-3 gap-y-1 md:contents">
                <p className="num font-semibold md:w-[150px]">
                  {overdue ? <span className="inline-flex items-center gap-1.5 text-error"><Icon name="alert" size={18} />{dueWords(o.on, today)}</span> : when}
                  {mode === "day" && !o.allDay && !overdue && <span className="block text-[14px] font-normal text-muted">{timeIn(o.startsAt, tz)}</span>}
                </p>
                <AreaTag area={o.area} />
              </div>
              <div className="col-start-1 row-start-2 min-w-0 md:col-start-3 md:row-start-1">
                <p className="font-semibold long-text"><Link href={`/calendar?view=list&d=${o.on}`}>{o.title}</Link></p>
                <p className="text-[15px] text-muted long-text">{whoFor(o, names)}</p>
              </div>
              <div className="col-start-2 row-span-2 row-start-1 self-center md:col-start-4 md:row-span-1 md:row-start-1">
                {canClose ? (
                  <form action={closeItemAction}>
                    <input type="hidden" name="id" value={o.id} />
                    <input type="hidden" name="status" value="done" />
                    <button type="submit" className={buttonClass("secondary", "sm", "min-w-[96px]")}>
                      <Icon name="check" className="text-teal" /> Done<span className="sr-only">: {o.title}, {whoFor(o, names)}</span>
                    </button>
                  </form>
                ) : (
                  <Link href={`/calendar?view=list&d=${o.on}`} className={buttonClass("secondary", "sm", "min-w-[80px]")}>
                    Open<span className="sr-only">: {o.title} on the calendar</span>
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {items.length > max && (
        <p className="mt-2"><Link href="/calendar?view=list">See all {items.length} on the calendar</Link></p>
      )}
    </>
  );
}

/** Status line for a horse: the next thing due, in words with an icon (never color alone). */
export function HorseStatus({ next, today, shots, loaded }: { next: Occurrence | null; today: string; shots?: Shots; loaded?: boolean }) {
  if (!next) return <span className="flex items-start gap-1.5 text-[15px] font-semibold text-muted long-text"><Icon name="calendar" size={18} className="mt-0.5 shrink-0" /><span>{quietWords(shots, loaded)}</span></span>;
  const overdue = next.on < today;
  const soon = !overdue && next.on <= today;
  return (
    <span className={cx("flex items-start gap-1.5 text-[15px] font-semibold long-text", overdue ? "text-error" : "text-gold-ink")}>
      <Icon name={overdue || soon ? "alert" : "clock"} size={18} className="mt-0.5" />
      {next.title}, {dueWords(next.on, today).toLowerCase()}
    </span>
  );
}
