import Link from "next/link";
import { addDays, dayShort } from "@/lib/care-dates";
import { Field, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { dollarBox, dollars, facts, box } from "@core/forms/show";
import { Badge } from "@core/ui/badge";
import { MoreBox } from "@core/ui/more-box";
import { adjustLine } from "../actions/adjust-line";
import { FIELD } from "../config/limits";
import { FLAG, ruleWords } from "../domain/rule-words";
import type { NamedLine } from "../services/load-run";
import { hoursWords, Name, Row } from "./bits";
import { SumLines } from "./sum-lines";

/** Days from the first day of a work week to its last. */
const LAST_OF_WEEK = 6;

function AdjustForm({ l }: { l: NamedLine }) {
  const at = l.id;
  return (
    <ActionForm action={adjustLine} submit="Save" variant="secondary" hidden={{ id: at }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Add money ($)" htmlFor={`add-${at}`} hint="A bonus, tips or gas money."><TextInput id={`add-${at}`} name="add" inputMode="decimal" autoComplete="off" defaultValue={l.add_cents > 0 ? dollarBox(l.add_cents) : ""} aria-describedby={`add-${at}-hint`} /></Field>
        <Field label="What it's for" htmlFor={`add-why-${at}`}><TextInput id={`add-why-${at}`} name="add_why" maxLength={FIELD.why} defaultValue={box(l.add_why)} /></Field>
        <Field label="Take money off ($)" htmlFor={`off-${at}`} hint="Money they already got, or rent they agreed to. Many states limit what you may take off."><TextInput id={`off-${at}`} name="off" inputMode="decimal" autoComplete="off" defaultValue={l.off_cents > 0 ? dollarBox(l.off_cents) : ""} aria-describedby={`off-${at}-hint`} /></Field>
        <Field label="Why it's taken off" htmlFor={`off-why-${at}`}><TextInput id={`off-why-${at}`} name="off_why" maxLength={FIELD.why} defaultValue={box(l.off_why)} /></Field>
      </div>
    </ActionForm>
  );
}
/** What one person gets on this pay run, how it adds up, and anything to look at first. */
export function RunLineRow({ l, canChange, back, person }: { l: NamedLine; canChange: boolean; back: boolean; person: string }) {
  return (
    <Row>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={person} className="inline-flex min-h-12 min-w-0 items-center text-[17px] font-semibold underline"><Name>{l.money_crew?.name}</Name></Link>
        <span className="text-[19px] font-semibold">{dollars(l.total_cents)}</span>
      </div>
      {back && <div><Badge tone="warn">Taken back in Money</Badge></div>}
      <SumLines s={{ hours: l.hours, overtime: l.overtime_hours, double: l.double_hours, work_cents: l.work_cents, extra_cents: l.extra_cents, add_cents: l.add_cents, add_why: l.add_why, off_cents: l.off_cents, off_why: l.off_why }} />
      {l.flags.map((k) => FLAG[k] && <p key={k} className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2 text-[15px]">{FLAG[k]}</p>)}
      {l.weeks.length > 0 && <MoreBox title="Week by week">
        <ul className="grid gap-3">{l.weeks.map((w) => (
          <li key={w.week} className="grid gap-1">
            <p className="font-semibold">Week of {dayShort(w.week)}{w.through < addDays(w.week, LAST_OF_WEEK) && `, through ${dayShort(w.through)}`}</p>
            <p>{facts(hoursWords(w.hours), Number(w.overtime) > 0 && `${Number(w.overtime)} overtime`, Number(w.double) > 0 && `${Number(w.double)} double`, w.extra_cents > 0 && `${dollars(w.extra_cents)} extra`)}</p>
            <p className="text-[15px] text-muted">{ruleWords(w)}</p>
            {w.both_ways && <p className="text-[15px] text-muted">Your work week starts on a new day here. The days in between were counted both ways, and the higher pay is used.</p>}
          </li>))}</ul>
      </MoreBox>}
      {canChange && <MoreBox key={`${l.add_cents}-${l.off_cents}-${l.add_why}-${l.off_why}`} title="Add money or take some off"><AdjustForm l={l} /></MoreBox>}
    </Row>
  );
}
