import Link from "next/link";
import { AreaTag } from "@/components/care/area-icon";
import { Icon } from "@core/ui/icons";
import { addDays, dayShort, dueWords, timeIn, weekdayShort } from "@/lib/care-dates";
import type { Occurrence } from "../../data/calendar-types";
import { itemHref } from "../../domain/item-href";
import { whoFor } from "../due-list";
import { DoneButton, MoveButton, SkipButton } from "../item-buttons";

const timeWords = (o: Occurrence, tz: string) => `${o.allDay ? "All day" : timeIn(o.startsAt, tz)}${o.endsOn > o.on ? ` until ${dayShort(o.endsOn)}` : ""}`;

function Row({ o, names, tz, today }: { o: Occurrence; names: Map<string, string>; tz: string; today: string }) {
  const target = { id: o.id, at: o.occursAt, title: o.title }, next = addDays(o.on < today ? today : o.on, 1);
  return (
    <li className="grid gap-1.5 border-b border-line px-4 py-3.5 last:border-b-0">
      <AreaTag area={o.area} className="justify-self-start" />
      <p className="text-[17px] font-bold long-text"><Link href={itemHref(o.id, o.occursAt)}>{o.title}</Link></p>
      <p className="text-[15.5px] text-muted long-text">{whoFor(o, names)} · {timeWords(o, tz)}{o.planWords ? ` · ${o.planWords}` : ""}</p>
      {o.endsOn < today && <p className="flex items-center gap-1.5 text-[15.5px] font-semibold text-error"><Icon name="alert" size={18} />{dueWords(o.on, today)}</p>}
      {o.on <= today && (
        <div className="mt-1 flex flex-wrap gap-2 print:hidden">
          <DoneButton {...target} />
          <MoveButton {...target} to={next} label={`Move to ${weekdayShort(next)}`} />
          <SkipButton {...target} />
        </div>
      )}
    </li>
  );
}

/** Dates in order, day by day, each with what you can do about it. */
export function Agenda({ items, names, tz, today, empty }: { items: Occurrence[]; names: Map<string, string>; tz: string; today: string; empty: string }) {
  if (!items.length) return <p className="rounded-[16px] border border-line bg-card p-4 text-muted">{empty}</p>;
  const days = [...new Set(items.map((o) => o.on))];
  return (
    <div className="grid gap-5">
      {days.map((day) => (
        <section key={day} aria-labelledby={`ag-${day}`}>
          <h2 id={`ag-${day}`} className="mb-2 text-[16.5px] text-muted">{day === today ? `Today, ${dayShort(day)}` : dayShort(day)}</h2>
          <ul className="overflow-hidden rounded-[16px] border border-line bg-card">{items.filter((o) => o.on === day).map((o) => <Row key={`${o.id}:${o.occursAt}`} o={o} names={names} tz={tz} today={today} />)}</ul>
        </section>
      ))}
    </div>
  );
}
