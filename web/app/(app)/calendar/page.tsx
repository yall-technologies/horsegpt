import type { Metadata } from "next";
import Link from "next/link";
import { closeItemAction, moveItemAction } from "@/app/(app)/care/actions";
import { AreaHelper } from "@/components/care/area-helper";
import { AreaGlyph, AreaTag, areaStyle } from "@/components/care/area-icon";
import { CalendarFilterPanel, CalendarFilterSelects } from "@/components/care/calendar-filters";
import { whoFor } from "@/components/care/due-list";
import { ItemActions } from "@/components/care/item-actions";
import { QuickAdd } from "@/components/care/quick-add";
import { TzCookie } from "@/components/care/tz-cookie";
import { buttonClass } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { AREA_BY_SLUG, isAreaSlug, type AreaSlug } from "@/lib/areas";
import { addDays, addMonths, dayShort, dayTitle, isYmd, monthTitle, repeatWords, startOfMonth, startOfWeek, timeIn, weekdayShort } from "@/lib/care-dates";
import { listCalendar, type Occurrence } from "@/lib/data/calendar";
import { careContext } from "@/lib/data/context";
import { pickPrompts } from "@features/chat-ai";

import { need } from "@core/data/need";
export const metadata: Metadata = { title: "Calendar" };

type View = "month" | "week" | "list";
type SP = { view?: string; d?: string; horse?: string | string[]; area?: string | string[]; add?: string };
const arr = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);
const PER_CELL = 3;

export default async function CalendarPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const c = await careContext({ days: 60 });
  const { tz, today, names } = c;
  const view: View = sp.view === "week" || sp.view === "list" ? sp.view : "month";
  const d = isYmd(sp.d) ? sp.d : today;
  const selHorses = arr(sp.horse).filter((h) => names.has(h)).slice(0, 200);
  const selAreas = arr(sp.area).filter(isAreaSlug) as AreaSlug[];
  const filter = { horseIds: selHorses, areas: selAreas };

  // Laptop range by view; phone always shows the week strip and the agenda from the chosen day.
  const monthStart = startOfWeek(startOfMonth(d));
  const range = view === "month" ? [monthStart, addDays(monthStart, 41)] : view === "week" ? [startOfWeek(d), addDays(startOfWeek(d), 6)] : [d, addDays(d, 30)];
  const weekStart = startOfWeek(d);
  const agendaEnd = addDays(d, 30);
  const from = [range[0], weekStart].sort()[0] ?? "";
  const to = [range[1], agendaEnd].sort().at(-1)!;
  const { rows, failed } = await listCalendar(from, to, tz, filter);
  const on = (day: string) => rows.filter((o) => o.on === day);
  const inRange = (a: string, b: string) => rows.filter((o) => o.on >= a && o.on <= b);

  const keep = (extra: Record<string, string>) => {
    const q = new URLSearchParams();
    q.set("view", view); q.set("d", d);
    selHorses.forEach((h) => q.append("horse", h)); selAreas.forEach((a) => q.append("area", a));
    for (const [k, v] of Object.entries(extra)) q.set(k, v);
    return `/calendar?${q}`;
  };
  const step = (n: number) => view === "month" ? addMonths(startOfMonth(d), n) : view === "week" ? addDays(d, 7 * n) : addDays(d, 30 * n);
  const title = view === "month" ? monthTitle(d) : view === "week" ? `Week of ${dayShort(weekStart)}` : `From ${dayShort(d)}`;
  const horseOpts = c.horses.map((h) => ({ id: h.id, name: names.get(h.id)! }));
  const prompt = pickPrompts({ horses: c.horses, records: c.records, items: c.items, answers: c.answers, today, limit: 3, area: "farrier" });
  const prompts = prompt.length ? prompt : pickPrompts({ horses: c.horses, records: c.records, items: c.items, answers: c.answers, today, limit: 3, area: "calendar" });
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
            <div className="hidden items-center gap-1 md:flex">
              <Link href={keep({ d: step(-1) })} aria-label="Earlier" className={buttonClass("ghost", "icon")}><Icon name="chevronLeft" size={22} /></Link>
              <Link href={keep({ d: step(1) })} aria-label="Later" className={buttonClass("ghost", "icon")}><Icon name="chevronRight" size={22} /></Link>
              <Link href={keep({ d: today })} className={buttonClass("secondary", "sm")}>Today</Link>
            </div>
            <div className="hidden flex-1 md:block" />
            <nav aria-label="Calendar view" className="hidden overflow-hidden rounded-[12px] border-[1.5px] border-line md:flex">
              {(["month", "week", "list"] as const).map((v) => (
                <Link key={v} href={`${keep({ view: v })}`} aria-current={v === view ? "page" : undefined}
                  className={cx("inline-flex min-h-12 items-center px-4 font-semibold capitalize no-underline", v === view ? "bg-ink text-white hover:text-white" : "bg-card text-ink hover:bg-soft hover:text-ink")}>
                  {v}
                </Link>
              ))}
            </nav>
            <QuickAdd horses={horseOpts} today={today} label={<><span className="md:hidden">Add</span><span className="hidden md:inline">Add event</span></>} mode="event" startOpen={sp.add === "1"} buttonClassName="max-md:min-h-14" />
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
              </div>
              <AreaHelper variant="card" prompts={prompts} area="calendar" today={today} />
            </div>
          ) : (
            <>
              {prompts.length > 0 && <AreaHelper variant="strip" prompts={prompts} area={need(prompts[0], "prompts[0]").area} today={today} className="mb-4 hidden md:flex" />}

              {/* Phone: week strip, two filters, then the agenda. */}
              <div className="grid gap-4 md:hidden">
                <WeekStrip start={weekStart} sel={d} today={today} count={(x) => on(x).length} href={(x) => keep({ d: x, view: "list" })} />
                <CalendarFilterSelects horses={horseOpts} selHorses={selHorses} selAreas={selAreas} />
                <Agenda items={inRange(d, agendaEnd)} names={names} tz={tz} today={today} from={d} />
              </div>

              <div className="hidden md:block">
                {view === "month" && <MonthGrid start={monthStart} month={d.slice(0, 7)} today={today} on={on} names={names} more={(x) => keep({ d: x, view: "list" })} />}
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

function MonthGrid({ start, month, today, on, names, more }: {
  start: string; month: string; today: string; on: (d: string) => Occurrence[]; names: Map<string, string>; more: (d: string) => string;
}) {
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const weeks = Array.from({ length: 6 }, (_, w) => days.slice(w * 7, w * 7 + 7)).filter((w, i) => i < 5 || (w[0] ?? "").slice(0, 7) === month);
  return (
    <div className="overflow-hidden rounded-[16px] border border-line bg-card">
      <table className="w-full table-fixed border-collapse">
        <caption className="sr-only">{monthTitle(month + "-01")}</caption>
        <thead className="bg-side">
          <tr>{days.slice(0, 7).map((x) => <th key={x} scope="col" className="px-2.5 py-2 text-left text-[14px] font-semibold text-muted">{weekdayShort(x)}</th>)}</tr>
        </thead>
        <tbody>
          {weeks.map((w) => (
            <tr key={w[0]}>
              {w.map((x) => {
                const items = on(x);
                const out = x.slice(0, 7) !== month;
                const isToday = x === today;
                return (
                  <td key={x} className="h-[124px] border-l border-t border-line p-1.5 align-top first:border-l-0">
                    <p className={cx("mb-1 px-1 text-[14px] font-semibold num", out && "font-normal text-muted")}>
                      {isToday ? <span className="inline-grid h-6 min-w-7 place-items-center rounded-[8px] bg-teal px-1.5 text-white">{Number(x.slice(8))}</span> : Number(x.slice(8))}
                      <span className="sr-only">{isToday ? ", today" : ""}{`, ${dayTitle(x)}`}{items.length ? `, ${items.length} ${items.length === 1 ? "item" : "items"}` : ""}</span>
                    </p>
                    {items.length > 0 && (
                      <ul className="grid gap-1">
                        {items.slice(0, PER_CELL).map((o) => <ItemChip key={`${o.id}:${o.on}`} o={o} names={names} href={more(x)} />)}
                      </ul>
                    )}
                    {items.length > PER_CELL && (
                      <Link href={more(x)} className="mt-1 inline-flex min-h-6 px-1 text-[13px] font-semibold">+{items.length - PER_CELL} more<span className="sr-only"> on {dayShort(x)}</span></Link>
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
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  return (
    <ol className="grid grid-cols-7 overflow-hidden rounded-[16px] border border-line bg-card">
      {days.map((x) => (
        <li key={x} className="min-h-[420px] border-l border-line first:border-l-0">
          <h2 className={cx("border-b border-line bg-side px-2.5 py-2 text-[14px] font-semibold", x === today ? "text-teal-dark" : "text-muted")}>
            {weekdayShort(x)} <span className={cx("num", x === today && "rounded-[6px] bg-teal px-1.5 text-white")}>{Number(x.slice(8))}</span>{x === today && <span className="sr-only"> (today)</span>}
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
        {Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((x) => {
          const n = count(x);
          const on = x === sel;
          return (
            <li key={x}>
              <Link href={href(x)} aria-current={on ? "date" : undefined}
                className={cx("grid min-h-16 place-items-center rounded-[14px] border-[1.5px] py-1.5 text-center leading-tight no-underline",
                  on ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink")}>
                <span className="text-[13.5px]">{weekdayShort(x)}</span>
                <span className="num text-[19px] font-bold">{Number(x.slice(8))}</span>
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
  if (!items.length) return <p className="rounded-[16px] border border-line bg-card p-4 text-muted">Nothing from {dayShort(from)} for the next 30 days with these filters.</p>;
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
                  <p className="text-[17px] font-bold long-text">{o.title}</p>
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
                  {o.next && <ItemActions id={o.id} title={o.title} on={o.on} />}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
