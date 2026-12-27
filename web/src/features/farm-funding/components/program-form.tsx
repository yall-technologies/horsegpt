"use client";
import { useId } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { boxAmount, SaveForm } from "@features/money";
import { programSaveAction } from "../actions/program-save-action";
import { BOXES } from "../config/limits";
import { PART_KEYS } from "../domain/application";
import { KIND_KEYS, KINDS, WHO, WHO_KEYS, type Program } from "../domain/program";
import { paperLines, questionLines } from "../domain/program-lines";

const ROWS = 6;
function Tick({ name, label, on }: { name: string; label: string; on: boolean }) {
  return <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name={name} value="1" defaultChecked={on} className="h-6 w-6 shrink-0" /><span>{label}</span></label>;
}
/** Admin: every fact of one program. The reason goes in the audit log with the old and new row. */
export function ProgramForm({ p, lossKinds }: { p?: Program; lossKinds: string[] }) {
  const id = useId();
  const box = (name: string, label: string, value: string | number | null | undefined, max: number, more: { hint?: string; type?: string; required?: boolean; numeric?: boolean } = {}) => (
    <Field label={label} htmlFor={`${id}-${name}`} hint={more.hint}><TextInput id={`${id}-${name}`} name={name} type={more.type ?? "text"} inputMode={more.numeric ? "numeric" : undefined} required={more.required} maxLength={more.type === "date" ? undefined : max} autoComplete="off" defaultValue={value ?? ""} aria-describedby={more.hint && `${id}-${name}-hint`} /></Field>
  );
  const area = (name: string, label: string, value: string, max: number, hint?: string, required = false) => (
    <Field label={label} htmlFor={`${id}-${name}`} hint={hint}><TextArea id={`${id}-${name}`} name={name} rows={hint ? ROWS : undefined} required={required} maxLength={max} defaultValue={value} aria-describedby={hint && `${id}-${name}-hint`} /></Field>
  );
  return (
    <SaveForm action={programSaveAction} name={p ? `Change ${p.name}` : "Add a program"} label="Save program">
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        {!p && box("program_key", "Short key", "", BOXES.key, { required: true, hint: "Small letters, numbers and lines under, like tx_hay_grant. It can't change later." })}
        {box("name", "Name", p?.name, BOXES.name, { required: true })}
        {box("agency", "Who runs it", p?.agency, BOXES.name, { required: true })}
        <Field label="Kind of help" htmlFor={`${id}-kind`}><Select id={`${id}-kind`} name="kind" defaultValue={p?.kind}>{KIND_KEYS.map((k) => <option key={k} value={k}>{KINDS[k]}</option>)}</Select></Field>
        <Field label="Who it's for" htmlFor={`${id}-who`}><Select id={`${id}-who`} name="who" defaultValue={p?.who}>{WHO_KEYS.map((k) => <option key={k} value={k}>{WHO[k]}</option>)}</Select></Field>
        {box("states", "Only in these states", p?.states.join(", "), BOXES.words, { hint: "Two letters each, with commas, like TX, OK. Empty means every state." })}
        {box("max", "Most it pays ($)", boxAmount(p?.maxCents), BOXES.line)}
      </div>
      {area("summary", "What it pays for", p?.summary ?? "", BOXES.summary, undefined, true)}
      {box("pays", "How much, in words", p?.pays, BOXES.words)}
      <div className="grid gap-4 sm:grid-cols-2">
        {box("link", "Official page", p?.link, BOXES.link, { type: "url", required: true })}
        {box("source_url", "Page these facts were read on", p?.sourceUrl, BOXES.link, { type: "url", required: true })}
        {box("checked_on", "Day you read it", p?.checkedOn, BOXES.line, { type: "date" })}
        {box("due_words", "About its dates, in words", p?.dueWords, BOXES.words)}
        {box("due_on", "One set last day", p?.dueOn, BOXES.line, { type: "date" })}
        {box("sort_order", "Order in the list", p?.sort, BOXES.key, { numeric: true })}
        {box("due_month", "Yearly date: month (1 to 12)", p?.dueMonth, BOXES.key, { numeric: true })}
        {box("due_day", "Yearly date: day", p?.dueDay, BOXES.key, { numeric: true })}
      </div>
      <Tick name="after_loss" label="It pays after a loss. The yearly date is then in the year after the loss" on={p?.afterLoss ?? false} />
      {box("loss_kinds", "Kinds of loss it covers", p?.lossKinds.join(", "), BOXES.words, { hint: `Keys with commas: ${lossKinds.join(", ")}. Empty means all.` })}
      {area("questions", "Questions", p ? questionLines(p.questions) : "", BOXES.list, "One on each line: key | question | yes or no, the answer that fits | why")}
      {area("papers", "Papers it asks for", p ? paperLines(p.papers) : "", BOXES.list, `One on each line: key | name | record to fill it from, if any (${PART_KEYS.join(", ")})`)}
      <Tick name="active" label="On the list" on={p?.active ?? true} />
      {area("reason", "Reason (saved in the audit log)", "", BOXES.reason, undefined, true)}
    </SaveForm>
  );
}
