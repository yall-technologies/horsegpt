import type { Metadata } from "next";
import Link from "next/link";
import { closeItemAction } from "../actions/close-item";
import { moveItemAction } from "../actions/move-item";
import { AreaGlyph, AreaTag, areaStyle } from "@/components/care/area-icon";
import { CalendarFilterPanel, CalendarFilterSelects } from "@/components/care/calendar-filters";
import { whoFor } from "./due-list";
import { AddDateForm } from "./add-date-form";
import { TzCookie } from "@/components/care/tz-cookie";
import { buttonClass } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { AREA_BY_SLUG, isAreaSlug, type AreaSlug } from "@/lib/areas";
import { addDays, dayShort, dayTitle, monthTitle, repeatWords, timeIn, weekdayShort } from "@/lib/care-dates";
import { listCalendar } from "../data/calendar-read";
import type { Occurrence } from "../data/calendar-types";
import { calendarQuery, calendarRange, calendarStep, parseCalendarDay, parseCalendarView, parseHorseFilter, type CalendarView } from "../domain/calendar-params";
import { loadDaysheetRules } from "../data/load-daysheet-rules";
import { careContext } from "../data/care-context";
export const calendarMetadata: Metadata = { title: "Calendar" };

type SP = { view?: string; d?: string; horse?: string | string[]; area?: string | string[]; add?: string };
const arr = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);
const MONTH_SLICE = 7;
const DAY_SLICE = 8;
const GRID_DAYS = 42;
const GRID_WEEKS = 6;
const WEEK_DAYS = 7;
const LAST_FULL_WEEK = 5;

export async function CalendarPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const rules = await loadDaysheetRules();
  const c = await careContext({ days: rules.dueHorizonDays });
  const { tz, today, names } = c;
  const view: CalendarView = parseCalendarView(sp.view);
  const d = parseCalendarDay(sp.d, today);
  const selHorses = parseHorseFilter(sp.horse, new Set(names.keys()));
  const selAreas = arr(sp.area).filter(isAreaSlug) as AreaSlug[];
  const filter = { horseIds: selHorses, areas: selAreas };

  const { monthStart, weekStart, agendaEnd, from, to } = calendarRange(view, d, rules.calendarAheadDays);
  const { rows, failed } = await listCalendar(from, to, tz, filter);
  const on = (day: string) => rows.filter((o) => o.on === day);
  const inRange = (a: string, b: string) => rows.filter((o) => o.on >= a && o.on <= b);

  const keep = (extra: Record<string, string>) => calendarQuery(view, d, selHorses, selAreas, extra);
  const step = (n: number) => calendarStep(view, d, n, rules.calendarAheadDays);
  const title = view === "month" ? monthTitle(d) : view === "week" ? `Week of ${dayShort(weekStart)}` : `From ${dayShort(d)}`;
  const horseOpts = c.horses.map((h) => ({ id: h.id, name: names.get(h.id)! }));
  const perCell = rules.monthCellCap;
  const nothingAtAll = !failed && c.items.length === 0 && rows.length === 0 && !selHorses.length && !selAreas.length;

  return (
    <>
      <TzCookie current={tz} />
      <div className="grid gap-6 md:grid-cols-[200px_minmax(0,1fr)] lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside aria-label="Filters" className="hidden pt-1 md:block">
          <CalendarFilterPanel horses={horseOpts} selHorses={selHorses} selAreas={selAreas} />
        </aside>

        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-3">
            <h1 className="min-w-0 flex-1 md:mr-2 md:flex-none"><span className="md:hidden">{monthTitle(d)}</span><span className="hidden md:inline">{title}</span></h1>
            <div className="flex items-center gap-1">
              <Link href={keep({ d: step(-1) })} aria-label="Earlier" className={buttonClass("ghost", "icon")}><Icon name="chevronLeft" size={22} /></Link>
              <Link href={keep({ d: step(1) })} aria-label="Later" className={buttonClass("ghost", "icon")}><Icon name="chevronRight" size={22} /></Link>
              <Link href={keep({ d: today })} className={buttonClass("secondary", "sm")}>Today</Link>
            </div>
            <div className="hidden flex-1 md:block" />
            <nav aria-label="Calendar view" className="flex overflow-hidden rounded-[12px] border-[1.5px] border-line">
              {(["month", "week", "list"] as const).map((v) => (
                <Link key={v} href={`${keep({ view: v })}`} aria-current={v === view ? "page" : undefined}
                  className={cx("inline-flex min-h-12 items-center px-4 font-semibold capitalize no-underline", v === view ? "bg-ink text-white hover:text-white" : "bg-card text-ink hover:bg-soft hover:text-ink")}>
                  {v}
                </Link>
              ))}
            </nav>
            <AddDateForm horses={horseOpts} today={today} startOpen={sp.add === "1"} />
          </div>

          {failed && (
            <p role="alert" className="mb-4 flex flex-wrap items-center gap-2 rounded-[12px] border border-error-line bg-error-soft p-3">
              <Icon name="alert" className="text-error" />The calendar didn&apos;t fully load. It may be a weak signal. <Link href={keep({})}>Try again</Link>
            </p>
          )}

          {nothingAtAll ? (
            <div className="grid gap-4">
              <div className="rounded-[16px] border border-line bg-card p-5">
                <h2>No dates yet</h2>
                <p className="mt-1 text-muted">Shots, farrier visits, entries, bills and chores from all 21 areas go on this one calendar. Add one, or let the calendar helper set up your reminders.</p>
                <p className="mt-3"><Link href="/calendar?add=1">Add the first date</Link> · <Link href="/reminders">Set a reminder</Link></p>
              </div>
              <AddDateForm horses={horseOpts} today={today} startOpen />
            </div>
          ) : (
            <>
              {/* Phone: week strip, two filters, then the agenda. */}
              <div className="grid gap-4 md:hidden">
                <WeekStrip start={weekStart} sel={d} today={today} count={(x) => on(x).length} href={(x) => keep({ d: x, view: "list" })} />
                <CalendarFilterSelects horses={horseOpts} selHorses={selHorses} selAreas={selAreas} />
                <Agenda items={inRange(d, agendaEnd)} names={names} tz={tz} today={today} from={d} />
              </div>

              <div className="hidden md:block">
                {view === "month" && <MonthGrid start={monthStart} month={d.slice(0, MONTH_SLICE)} today={today} on={on} names={names} more={(x) => keep({ d: x, view: "list" })} perCell={perCell} />}
                {view === "week" && <WeekGrid start={weekStart} today={today} on={on} names={names} tz={tz} />}
                {view === "list" && <Agenda items={inRange(d, agendaEnd)} names={names} tz={tz} today={today} from={d} />}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

function ItemChip({ o, names, tz, href }: { o: Occurrence; names: Map<string, string>; tz?: string; href: string }) {
  const a = AREA_BY_SLUG[o.area];
  const who = o.animalIds.length ? whoFor(o, names) : o.animalId ? names.get(o.animalId) : null;
  return (
    <li style={areaStyle(o.area)} title={`${a.short}: ${o.title}${who ? ` · ${who}` : ""}`}>
      <Link href={href} className="flex items-start gap-1 rounded-[6px] border-l-[3px] border-[var(--ac)] bg-[color-mix(in_srgb,var(--ac)_9%,var(--color-card))] px-1.5 py-1 text-[13px] leading-[1.25] text-ink no-underline hover:text-ink hover:brightness-95">
      <AreaGlyph area={o.area} size={14} className="mt-[1px] text-[var(--ac)]" />
      <span className="line-clamp-2 min-w-0 break-words">
        <span className="sr-only">{a.short}: </span>
        {tz && !o.allDay && <span className="num font-semibold">{timeIn(o.startsAt, tz)} </span>}
        {o.title}{who ? ` · ${who}` : ""}
      </span>
      </Link>
    </li>
  );
}

function MonthGrid({ start, month, today, on, names, more, perCell }: {
  start: string; month: string; today: string; on: (d: string) => Occurrence[]; names: Map<string, string>; more: (d: string) => string; perCell: number;
}) {
  const days = Array.from({ length: GRID_DAYS }, (_, i) => addDays(start, i));
  const weeks = Array.from({ length: GRID_WEEKS }, (_, w) => days.slice(w * WEEK_DAYS, w * WEEK_DAYS + WEEK_DAYS)).filter((w, i) => i < LAST_FULL_WEEK || (w[0] ?? "").slice(0, MONTH_SLICE) === month);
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
                      <ul className="grid gap-1">
                        {items.slice(0, perCell).map((o) => <ItemChip key={`${o.id}:${o.on}`} o={o} names={names} href={more(x)} />)}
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

function WeekGrid({ start, today, on, names, tz }: { start: string; today: string; on: (d: string) => Occurrence[]; names: Map<string, string>; tz: string }) {
  const days = Array.from({ length: WEEK_DAYS }, (_, i) => addDays(start, i));
  return (
    <ol className="grid grid-cols-7 overflow-hidden rounded-[16px] border border-line bg-card">
      {days.map((x) => (
        <li key={x} className="min-h-[420px] border-l border-line first:border-l-0">
          <h2 className={cx("border-b border-line bg-side px-2.5 py-2 text-[14px] font-semibold", x === today ? "text-teal-dark" : "text-muted")}>
            <Link href={`/calendar?view=list&d=${x}`} className="text-inherit no-underline hover:underline">{weekdayShort(x)} <span className={cx("num", x === today && "rounded-[6px] bg-teal px-1.5 text-white")}>{Number(x.slice(DAY_SLICE))}</span></Link>{x === today && <span className="sr-only"> (today)</span>}
          </h2>
          <ul className="grid gap-1 p-1.5">
            {on(x).map((o) => <ItemChip key={`${o.id}:${o.on}`} o={o} names={names} tz={tz} href={`/calendar?view=list&d=${x}`} />)}
          </ul>
        </li>
      ))}
    </ol>
  );
}

function WeekStrip({ start, sel, today, count, href }: { start: string; sel: string; today: string; count: (d: string) => number; href: (d: string) => string }) {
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

function Agenda({ items, names, tz, today, from }: { items: Occurrence[]; names: Map<string, string>; tz: string; today: string; from: string }) {
  if (!items.length) return <p className="rounded-[16px] border border-line bg-card p-4 text-muted">Nothing from {dayShort(from)} for the next stretch with these filters. <Link href="/calendar?add=1">Add a date</Link> or <Link href="/reminders">set a reminder</Link>.</p>;
  const days = [...new Set(items.map((o) => o.on))];
  return (
    <div className="grid gap-5">
      {days.map((day) => (
        <section key={day} aria-labelledby={`ag-${day}`}>
          <h2 id={`ag-${day}`} className="mb-2 text-[16.5px] text-muted">{day === today ? `Today, ${dayShort(day)}` : dayShort(day)}</h2>
          <ul className="overflow-hidden rounded-[16px] border border-line bg-card">
            {items.filter((o) => o.on === day).map((o) => {
              const rep = repeatWords(o.repeatRule);
              return (
                <li key={`${o.id}:${o.on}`} className="grid gap-1.5 border-b border-line px-4 py-3.5 last:border-b-0">
                  <AreaTag area={o.area} className="justify-self-start" />
                  <p className="text-[17px] font-bold long-text"><Link href={`/calendar?view=list&d=${o.on}`}>{o.title}</Link></p>
                  <p className="text-[15.5px] text-muted long-text">{whoFor(o, names)} · {o.allDay ? "All day" : timeIn(o.startsAt, tz)}{rep ? ` · ${rep}` : ""}</p>
                  {o.next && o.on <= today && (
                    <div className="mt-1 flex flex-wrap gap-2">
                      <form action={closeItemAction}>
                        <input type="hidden" name="id" value={o.id} /><input type="hidden" name="status" value="done" />
                        <button className={buttonClass("secondary", "sm")}><Icon name="check" className="text-teal" />Done<span className="sr-only">: {o.title}</span></button>
                      </form>
                      <form action={moveItemAction}>
                        <input type="hidden" name="id" value={o.id} /><input type="hidden" name="to" value={addDays(o.on, 1)} />
                        <button className={buttonClass("ghost", "sm")}>Move to {weekdayShort(addDays(o.on, 1))}<span className="sr-only">: {o.title}</span></button>
                      </form>
                      <form action={closeItemAction}>
                        <input type="hidden" name="id" value={o.id} /><input type="hidden" name="status" value="skipped" />
                        <button className={buttonClass("ghost", "sm")}>Skip<span className="sr-only">: {o.title}</span></button>
                      </form>
                    </div>
                  )}
                  {o.next && <p className="text-[15px]"><Link href={`/calendar?view=list&d=${o.on}`}>Open this date</Link></p>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
