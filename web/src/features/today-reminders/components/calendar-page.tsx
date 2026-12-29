import type { Metadata } from "next";
import Link from "next/link";
import { CalendarFilterPanel, CalendarFilterSelects } from "@/components/care/calendar-filters";
import { TzCookie } from "@/components/care/tz-cookie";
import { PrintButton } from "@/components/riding/print-button";
import { buttonClass } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { isAreaSlug, type AreaSlug } from "@/lib/areas";
import { dayShort, dayTitle, monthTitle } from "@/lib/care-dates";
import { listCalendar } from "../data/calendar-read";
import { careContext } from "../data/care-context";
import { formChoices } from "../data/item-data";
import { loadDaysheetRules } from "../data/load-daysheet-rules";
import { todayOn } from "../data/today-on";
import { TodayGate } from "./today-gate";
import { CALENDAR_VIEWS, calendarQuery, calendarRange, calendarStep, parseCalendarDay, parseCalendarView, parseHorseFilter, type CalendarView } from "../domain/calendar-params";
import { AddItem } from "./add-item";
import { Agenda } from "./calendar/agenda";
import { MONTH_SLICE } from "./calendar/grid-sizes";
import { MonthGrid } from "./calendar/month-grid";
import { PhoneMonth } from "./calendar/phone-month";
import { SearchBox, SearchResults } from "./calendar/search";
import { WeekGrid, WeekStrip } from "./calendar/week-views";
import { newValues } from "./item-form/start-values";
import { UndoBar } from "./undo-bar";

export const calendarMetadata: Metadata = { title: "Calendar" };

type SP = { view?: string; d?: string; horse?: string | string[]; area?: string | string[]; add?: string; q?: string };
const arr = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

function ViewTabs({ view, href }: { view: CalendarView; href: (v: CalendarView) => string }) {
  return (
    <nav aria-label="Calendar view" className="flex overflow-hidden rounded-[12px] border-[1.5px] border-line print:hidden">
      {CALENDAR_VIEWS.map((v) => (
        <Link key={v} href={href(v)} aria-current={v === view ? "page" : undefined}
          className={cx("inline-flex min-h-12 items-center px-3.5 font-semibold capitalize no-underline", v === view ? "bg-ink text-white hover:text-white" : "bg-card text-ink hover:bg-soft hover:text-ink")}>{v}</Link>
      ))}
    </nav>
  );
}

export async function CalendarPage({ searchParams }: { searchParams: Promise<SP> }) {
  if (!(await todayOn())) return <TodayGate>{null}</TodayGate>;
  const sp = await searchParams;
  const rules = await loadDaysheetRules();
  const [c, choices] = await Promise.all([careContext({ days: rules.dueHorizonDays }), formChoices()]);
  const { tz, today, names } = c;
  const view = parseCalendarView(sp.view), d = parseCalendarDay(sp.d, today), q = (sp.q ?? "").trim();
  const selHorses = parseHorseFilter(sp.horse, new Set(names.keys()));
  const selAreas = arr(sp.area).filter(isAreaSlug) as AreaSlug[];

  const { monthStart, weekStart, agendaEnd, from, to } = calendarRange(view, d, rules.calendarAheadDays);
  const { rows, failed } = await listCalendar(from, to, tz, { horseIds: selHorses, areas: selAreas });
  const on = (day: string) => rows.filter((o) => o.on <= day && o.endsOn >= day);
  const list = view === "day" ? on(d).map((o) => ({ ...o, on: d })) : rows.filter((o) => o.on >= d && o.on <= agendaEnd);

  const keep = (extra: Record<string, string>) => calendarQuery(view, d, selHorses, selAreas, extra);
  const step = (n: number) => calendarStep(view, d, n, rules.calendarAheadDays);
  const title = view === "month" ? monthTitle(d) : view === "week" ? `Week of ${dayShort(weekStart)}` : view === "day" ? dayTitle(d) : `From ${dayShort(d)}`;
  const horseOpts = c.horses.map((h) => ({ id: h.id, name: names.get(h.id)! }));
  const nothingAtAll = !failed && c.items.length === 0 && rows.length === 0 && !selHorses.length && !selAreas.length;
  const day = (x: string) => keep({ d: x, view: "day" });
  const agenda = <Agenda items={list} names={names} tz={tz} today={today} empty={view === "day" ? `Nothing on ${dayShort(d)} with these filters.` : `Nothing from ${dayShort(d)} for the next ${rules.calendarAheadDays} days with these filters.`} />;

  return (
    <>
      <TzCookie current={tz} /><UndoBar />
      <div className="grid gap-6 md:grid-cols-[200px_minmax(0,1fr)] lg:grid-cols-[220px_minmax(0,1fr)] print:block">
        <aside aria-label="Filters" className="hidden pt-1 md:block print:hidden"><CalendarFilterPanel horses={horseOpts} selHorses={selHorses} selAreas={selAreas} /></aside>

        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h1 className="min-w-0 flex-1 md:mr-2 md:flex-none"><span className="md:hidden">{view === "day" ? dayShort(d) : monthTitle(d)}</span><span className="hidden md:inline">{title}</span></h1>
            <div className="flex items-center gap-1 print:hidden">
              <Link href={keep({ d: step(-1) })} aria-label="Earlier" className={buttonClass("ghost", "icon")}><Icon name="chevronLeft" size={22} /></Link>
              <Link href={keep({ d: step(1) })} aria-label="Later" className={buttonClass("ghost", "icon")}><Icon name="chevronRight" size={22} /></Link>
              <Link href={keep({ d: today })} className={buttonClass("secondary", "sm")}>Today</Link>
            </div>
            <div className="hidden flex-1 md:block" />
            <ViewTabs view={view} href={(v) => keep({ view: v })} />
          </div>
          <div className="mb-4 flex flex-wrap gap-2 print:hidden">
            <SearchBox q={q} />
            <AddItem start={newValues({ date: d >= today ? d : today }, rules)} choices={choices} alertsMax={rules.alertsMax} startOpen={sp.add === "1"} />
            {view === "day" && <PrintButton />}
          </div>

          {failed && (
            <p role="alert" className="mb-4 flex flex-wrap items-center gap-2 rounded-[12px] border border-error-line bg-error-soft p-3">
              <Icon name="alert" className="text-error" />The calendar didn&apos;t fully load. It may be a weak signal. <Link href={keep({})}>Try again</Link>
            </p>
          )}

          {q ? <SearchResults q={q} tz={tz} today={today} /> : nothingAtAll ? (
            <div className="rounded-[16px] border border-line bg-card p-5">
              <h2>No dates yet</h2>
              <p className="mt-1 text-muted">Shots, farrier visits, entries, bills and chores all go on this one calendar. Tap Add a date for the first one, or log a vet or farrier visit and the next date goes on by itself.</p>
            </div>
          ) : (
            <>
              {/* Phone: the month or the week to tap, two filters, then the agenda. */}
              <div className="grid gap-4 md:hidden print:hidden">
                {view === "month" ? <PhoneMonth start={monthStart} month={d.slice(0, MONTH_SLICE)} sel={d} today={today} count={(x) => on(x).length} href={day} />
                  : <WeekStrip start={weekStart} sel={d} today={today} count={(x) => on(x).length} href={day} />}
                <CalendarFilterSelects horses={horseOpts} selHorses={selHorses} selAreas={selAreas} />
                {agenda}
              </div>
              <div className="hidden md:block print:block">
                {view === "month" && <MonthGrid start={monthStart} month={d.slice(0, MONTH_SLICE)} today={today} on={on} names={names} more={day} perCell={rules.monthCellCap} />}
                {view === "week" && <WeekGrid start={weekStart} today={today} on={on} names={names} tz={tz} />}
                {(view === "list" || view === "day") && agenda}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
