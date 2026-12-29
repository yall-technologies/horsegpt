"use client";
import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { markDoneAction } from "../actions/mark-done";
import { snoozeAction } from "../actions/snooze-due";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Badge, Button, EmptyState } from "@core/ui";
import { addDays, dayShortFull, dueWords, longDate } from "@/lib/care-dates";
import { BUCKET_WORDS, CATEGORY_WORDS, groupDue, intervalsOf, rollNext, type Category, type DueItem } from "../domain/due-rules";
import { itemHref } from "../domain/item-href";
import { DAYSHEET_DEFAULTS, type DaysheetRules } from "../config/daysheet-defaults";
import { HorseOptions } from "@/components/horses/horse-options";

export type DueRow = DueItem & { startsAt: string | null; allDay: boolean };
const BUCKET_TONE = { overdue: "danger", today: "warn", week: "teal", later: "neutral" } as const;
const CAN_LOG: Category[] = ["vaccine", "deworm", "farrier", "dental", "coggins"];

/** The one Due soon list: overdue, today, this week, later. Filter by horse and kind. Done logs the record and books the next one; Move puts it on another day. */
export function DueSoon({ items, horses, today, rules = DAYSHEET_DEFAULTS, openDates = false }: { items: DueRow[]; horses: { id: string; name: string }[]; today: string; rules?: DaysheetRules; openDates?: boolean }) {
  const [horse, setHorse] = useState("");
  const [cat, setCat] = useState("");
  const shown = useMemo(() => items.filter((i) => (!horse || i.horseId === horse || !i.horseId) && (!cat || i.category === cat)), [items, horse, cat]);
  const groups = groupDue(shown);
  // 1.21: the list only offered the kinds already due (often just "Farrier"), so it looked broken. Show every kind with its count.
  const cats = Object.keys(CATEGORY_WORDS) as Category[];
  const countOf = (c: string) => items.filter((i) => (!horse || i.horseId === horse || !i.horseId) && i.category === c).length;
  const overdue = shown.filter((i) => i.bucket === "overdue").length;
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Horse" htmlFor="due-horse"><Select id="due-horse" value={horse} onChange={(e) => setHorse(e.target.value)}><option value="">Whole barn</option><HorseOptions horses={horses} /></Select></Field>
        <Field label="What" htmlFor="due-cat"><Select id="due-cat" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Everything</option>{cats.map((c) => <option key={c} value={c}>{CATEGORY_WORDS[c]} ({countOf(c)})</option>)}</Select></Field>
      </div>
      {shown.length === 0 ? (
        <EmptyState icon="check" title={items.length === 0 ? "Nothing is due" : "Nothing matches that filter"} body={items.length === 0 ? "Vaccines, deworming, farrier, dental, Coggins, medicine, chores and truck dates show up here as they come due. Log a vet or farrier visit and the next date appears on its own." : "Pick a different horse or kind."} action={items.length === 0 ? { label: "Add a date", href: "/calendar?add=1" } : { label: "Show the whole barn", href: "/reminders" }} />
      ) : (
        <>
          <p role="status" className="text-[16px]">{overdue > 0 ? <span className="font-semibold text-error">{overdue} overdue. </span> : null}{shown.length} item{shown.length === 1 ? "" : "s"} in all.</p>
          {groups.map((g) => (
            <section key={g.bucket} aria-labelledby={`due-${g.bucket}`} className="grid gap-2">
              <h3 id={`due-${g.bucket}`} className="flex items-center gap-2 text-[18px]">{BUCKET_WORDS[g.bucket]} <Badge tone={BUCKET_TONE[g.bucket]}>{g.items.length}</Badge></h3>
              <ul className="grid gap-2">{g.items.map((i) => <Row key={i.key} i={i} today={today} rules={rules} openDates={openDates} />)}</ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}

function Row({ i, today, rules, openDates }: { i: DueRow; today: string; rules: DaysheetRules; openDates: boolean }) {
  const [open, setOpen] = useState<"done" | "snooze" | null>(null);
  const [dr, doneAction, donePending] = useActionState(markDoneAction, null);
  const [sr, snoozeRun, snoozePending] = useActionState(snoozeAction, null);
  const canLog = CAN_LOG.includes(i.category);
  const guess = rollNext(i.category, today, null, rules);
  const interval = intervalsOf(rules)[i.category];
  const PRODUCT_MAX = 120;
  const NOTE_MAX = 300;
  const CUSTOM_DAYS_MAX = 1500;
  const hidden = (
    <>
      <input type="hidden" name="event" value={i.eventId ?? ""} /><input type="hidden" name="occurs" value={i.occursAt ?? ""} /><input type="hidden" name="horse" value={i.horseId ?? ""} />
      <input type="hidden" name="category" value={i.category} /><input type="hidden" name="title" value={i.title} /><input type="hidden" name="starts" value={i.startsAt ?? ""} /><input type="hidden" name="allDay" value={i.allDay ? "1" : "0"} />
    </>
  );
  const finished = dr?.ok || sr?.ok;
  return (
    <li className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="teal">{CATEGORY_WORDS[i.category]}</Badge>
        <span className={`text-[16px] ${i.bucket === "overdue" ? "font-semibold text-error" : "text-muted"}`}>{i.bucket === "overdue" || i.bucket === "today" ? dueWords(i.dueOn, today) : dayShortFull(i.dueOn, today)}</span>
      </div>
      <p className="font-semibold long-text">{openDates && i.eventId ? <Link href={itemHref(i.eventId, i.occursAt)}>{i.title}</Link> : i.title}{i.horseName ? <span className="font-normal text-muted"> · {i.horseName}</span> : <span className="font-normal text-muted"> · {i.personal ? "just you" : "whole barn"}</span>}</p>
      {i.why && <p className="text-[15.5px] text-muted long-text">{i.why}</p>}
      {!finished && (
        <div className="flex flex-wrap gap-2">
          {i.category === "medicine" ? <Link href="/health/medicine" className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-teal bg-teal px-4 font-semibold text-white no-underline">Give it</Link>
            : i.category === "gear" ? <Link href="/barn/tack" className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-line px-4 font-semibold no-underline">Open truck and trailer</Link>
            : <Button size="sm" variant="primary" icon="check" onClick={() => setOpen(open === "done" ? null : "done")} aria-expanded={open === "done"}>{canLog ? "Done: log it" : "Done"}</Button>}
          {i.category !== "medicine" && (i.eventId || canLog) && <Button size="sm" variant="ghost" icon="calendar" onClick={() => setOpen(open === "snooze" ? null : "snooze")} aria-expanded={open === "snooze"}>Move</Button>}
        </div>
      )}
      {open === "done" && !finished && (
        <form action={doneAction} className="grid gap-3 rounded-[12px] bg-side p-3">
          {hidden}
          <Field label="Day it was done" htmlFor={`d-${i.key}`}><TextInput id={`d-${i.key}`} name="date" type="date" defaultValue={today} max={today} required /></Field>
          {canLog && <Field label="Product or who did it (optional)" htmlFor={`p-${i.key}`}><TextInput id={`p-${i.key}`} name="product" maxLength={PRODUCT_MAX} autoComplete="off" /></Field>}
          <Field label="Note (optional)" htmlFor={`n-${i.key}`}><TextInput id={`n-${i.key}`} name="note" maxLength={NOTE_MAX} autoComplete="off" /></Field>
          {canLog && (
            <Field label="Next one in how many days" htmlFor={`x-${i.key}`} hint={guess ? `Leave empty for the usual: ${interval?.words}. That would be ${longDate(guess)}.` : undefined}>
              <TextInput id={`x-${i.key}`} name="days" type="number" inputMode="numeric" min={1} max={CUSTOM_DAYS_MAX} aria-describedby={`x-${i.key}-hint`} />
            </Field>
          )}
          <div><Button type="submit" variant="primary" disabled={donePending}>{donePending ? "Saving..." : canLog ? "Log it and book the next" : "Mark done"}</Button></div>
        </form>
      )}
      {open === "snooze" && !finished && (
        <form action={snoozeRun} className="flex flex-wrap items-end gap-3 rounded-[12px] bg-side p-3">
          {hidden}
          <Field label="Move it to" htmlFor={`s-${i.key}`} className="min-w-[10rem] flex-1">
            <Select id={`s-${i.key}`} name="days" defaultValue={String(rules.snoozeDays[1] ?? rules.snoozeDays[0])}>{rules.snoozeDays.map((n) => <option key={n} value={n}>{longDate(addDays(today, n))}</option>)}</Select>
          </Field>
          <Button type="submit" variant="secondary" disabled={snoozePending}>{snoozePending ? "Moving..." : "Move it"}</Button>
        </form>
      )}
      <Note r={dr ?? sr} />
    </li>
  );
}
