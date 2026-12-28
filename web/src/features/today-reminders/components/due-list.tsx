import Link from "next/link";
import { buttonClass } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { dayShort, dueWords, timeIn } from "@/lib/care-dates";
import type { Occurrence } from "../data/calendar-types";
import type { Lang } from "@core/i18n";
import { dateLocale } from "@features/today-reminders/domain/date-locale";
import { DAYSHEET_DEFAULTS } from "../config/daysheet-defaults";
import { AreaTag } from "@/components/care/area-icon";
import { itemHref } from "../domain/item-href";
import { NOT_A_HORSE } from "../domain/not-a-horse";
import { foldList, isFolded } from "../domain/missed";
import { ClearMissedButton, DoneButton } from "./item-buttons";

export type HorseNames = Map<string, string>;

export function whoFor(o: Occurrence, names: HorseNames) {
  const other = o.animalIds.length ? undefined : NOT_A_HORSE[o.kind];
  if (other) return other === "stock" ? "Livestock" : "Brand";
  if (!o.animalIds.length) return o.kind === "personal" ? "Just you" : "Whole barn";
  const nm = o.animalIds.map((id) => names.get(id) ?? "A horse no longer on your list");
  const WHO_SHORT = 3;
  const WHO_KEEP = 2;
  return nm.length > WHO_SHORT ? `${nm.slice(0, WHO_KEEP).join(", ")} and ${nm.length - WHO_KEEP} more` : nm.join(", ");
}

// Rows of calendar items (due today, this week, overdue): when, area tag (icon + word + color), what, which horse,
// and Done (writes the record, with Undo), Clear missed for a repeating item left open for days, or Open. The page shows one UndoBar.
export function DueList({ items, names, tz, today, mode, max = DAYSHEET_DEFAULTS.dueListCap, label, lang = "en" }: {
  items: (Occurrence & { missed?: number })[]; names: HorseNames; tz: string; today: string; mode: "time" | "day"; max?: number; label: string; lang?: Lang;
}) {
  // By time of day every round counts; by day, something that repeats is one line.
  const rows = mode === "day" ? foldList(items, today) : items;
  const shown = rows.slice(0, max);
  return (
    <>
      <ul aria-label={label} className="overflow-hidden rounded-[16px] border border-line bg-card">
        {shown.map((o) => {
          const overdue = o.endsOn < today;
          const canClose = o.on <= today;
          const target = { id: o.id, at: o.occursAt, title: o.title };
          const when = mode === "time" ? (o.allDay ? "All day" : timeIn(o.startsAt, tz)) : dayShort(o.on, dateLocale(lang));
          return (
            <li key={`${o.id}:${o.occursAt}`} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 border-b border-line px-4 py-3 last:border-b-0 md:grid-cols-[150px_1fr_auto] md:px-4">
              <div className="col-start-1 row-start-1 flex flex-wrap items-center gap-x-3 gap-y-1 md:row-span-2">
                <p className="num font-semibold md:w-[150px]">
                  {overdue ? <span className="inline-flex items-center gap-1.5 text-error"><Icon name="alert" size={18} />{dueWords(o.on, today, lang)}</span> : when}
                  {mode === "day" && !o.allDay && !overdue && <span className="block text-[14px] font-normal text-muted">{timeIn(o.startsAt, tz)}</span>}
                </p>
                <AreaTag area={o.area} className="md:hidden" />
              </div>
              <div className="col-start-1 row-start-2 min-w-0 md:col-start-2 md:row-span-2 md:row-start-1">
                <AreaTag area={o.area} className="mb-1 max-md:hidden" />
                <p className="font-semibold long-text"><Link href={itemHref(o.id, o.occursAt)}>{o.title}</Link></p>
                <p className="text-[15px] text-muted long-text">{whoFor(o, names)}{isFolded(o) ? <> · <span>missed</span> {o.missed} <span>times</span></> : null}{o.planWords && !isFolded(o) ? <> · <span>{o.planWords}</span></> : null}</p>
              </div>
              <div className="col-start-2 row-span-2 row-start-1 self-center md:col-start-3">
                {canClose ? (isFolded(o) ? <ClearMissedButton {...target} className="min-w-[96px]" /> : <DoneButton {...target} className="min-w-[96px]" />) : (
                  <Link href={itemHref(o.id, o.occursAt)} className={buttonClass("secondary", "sm", "min-w-[80px]")}>
                    Open<span className="sr-only">: {o.title}</span>
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {rows.length > max && (
        <p className="mt-2"><Link href="/calendar?view=list">See all {rows.length} on the calendar</Link></p>
      )}
    </>
  );
}

/** Status line for a horse: the next thing due, in words with an icon (never color alone). */
export function HorseStatus({ next, today, lang = "en" }: { next: Occurrence | null; today: string; lang?: Lang }) {
  if (!next) return <span className="flex items-center gap-1.5 text-[15px] font-semibold text-ok"><Icon name="check" size={18} />Nothing coming up</span>;
  const overdue = next.endsOn < today;
  const soon = !overdue && next.on <= today;
  return (
    <span className={cx("flex items-start gap-1.5 text-[15px] font-semibold long-text", overdue ? "text-error" : "text-gold-ink")}>
      <Icon name={overdue || soon ? "alert" : "clock"} size={18} className="mt-0.5" />
      {next.title}, {dueWords(next.on, today, lang).toLowerCase()}
    </span>
  );
}
