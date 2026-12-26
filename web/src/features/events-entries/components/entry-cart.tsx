"use client";
import { useState, useTransition, type FormEvent } from "react";
import { money } from "@/lib/events-core";
import { Field, Select, TextInput } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { sendEntriesAction } from "../actions/send-entries";
import type { FormResult } from "../domain/form";
import { blankLine, canPick, cartTotal, lineNotes, sameAsLast, type CartClass, type CartHorse, type Line, type PastLine } from "../domain/entry-lines";

type Props = {
  event: { id: string; slug: string; terms: string | null }; classes: CartClass[]; horses: CartHorse[]; rider: string; max: number;
  pre: { classId: string | null; horseId: string | null }; last: { event: string; lines: PastLine[] } | null;
};

/** One entry by default; add as many as you like and send them together. */
export function EntryCart({ event, classes, horses, rider, max, pre, last }: Props) {
  const usual = { horse: pre.horseId ?? horses[0]?.id ?? "", rider };
  const [lines, setLines] = useState<Line[]>([blankLine(0, { ...usual, classId: pre.classId ?? "" })]);
  const [next, setNext] = useState(1);
  const [agreed, setAgreed] = useState(false);
  const [result, setResult] = useState<FormResult>(null);
  const [busy, start] = useTransition();
  const again = last ? sameAsLast(last.lines, classes, horses, next).slice(0, max) : [];
  const edit = (key: number, patch: Partial<Line>) => setLines((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const fresh = (list: Line[]) => { setLines(list); setNext((n) => n + list.length + 1); };

  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    f.set("lines", JSON.stringify(lines));
    start(async () => {
      const r = await sendEntriesAction(null, f);
      setResult(r);
      if (r?.ok) fresh([blankLine(next, usual)]);
    });
  };
  return (
    <form onSubmit={send} className="grid gap-4">
      <input type="hidden" name="event" value={event.id} /><input type="hidden" name="slug" value={event.slug} />
      {again.length > 0 && last && <Button variant="secondary" size="sm" className="justify-self-start" onClick={() => fresh(again)}>Same as at {last.event}</Button>}
      {lines.map((l, i) => (
        <LineFields key={l.key} l={l} first={i === 0} title={lines.length > 1 ? `Entry ${i + 1}` : null} classes={classes} horses={horses} edit={(p) => edit(l.key, p)}
          drop={lines.length > 1 ? () => setLines((all) => all.filter((x) => x.key !== l.key)) : undefined} />
      ))}
      {event.terms && (
        <div className="grid gap-2 rounded-[14px] border border-line bg-side p-3">
          <p className="font-semibold">Entry rules for this event</p>
          <div className="max-h-48 overflow-y-auto whitespace-pre-line text-[15px] long-text" tabIndex={0} role="region" aria-label="Entry rules">{event.terms}</div>
          <label className="flex min-h-11 items-center gap-2.5 font-semibold"><input type="checkbox" name="agree" value="1" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="h-5 w-5 accent-teal" />I read these and agree</label>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" disabled={busy} aria-busy={busy}>{busy ? "Working…" : lines.length === 1 ? "Send entry" : `Send ${lines.length} entries`}</Button>
        {lines.length < max && <Button variant="secondary" icon="plus" onClick={() => { setLines((all) => [...all, blankLine(next, { ...usual, rider: all.at(-1)?.rider ?? rider })]); setNext((n) => n + 1); }}>Add another entry</Button>}
        <p className="text-[15px] text-muted num" aria-live="polite">Adds {money(cartTotal(lines, classes))} to what you owe.</p>
      </div>
      {result && <p role={result.ok ? "status" : "alert"} className={cx("flex items-start gap-2 rounded-[12px] border px-3 py-2 font-semibold", result.ok ? "border-ok-line bg-ok-soft" : "border-error-line bg-error-soft")}>
        <Icon name={result.ok ? "check" : "alert"} className="mt-0.5 shrink-0" />{result.message}</p>}
    </form>
  );
}

function LineFields({ l, first, title, classes, horses, edit, drop }: { l: Line; first: boolean; title: string | null; classes: CartClass[]; horses: CartHorse[]; edit: (p: Partial<Line>) => void; drop?: () => void }) {
  const c = classes.find((x) => x.id === l.classId);
  const notes = lineNotes(l, c, horses.find((h) => h.id === l.horse));
  const id = (k: string) => (first ? `en-${k}` : `en-${k}-${l.key}`);
  return (
    <fieldset className={cx("grid gap-3", title && "rounded-[14px] border border-line p-3")}>
      {title && <legend className="px-1 font-semibold">{title}</legend>}
      <div className="grid items-start gap-3 md:grid-cols-2">
        <Field label="Class" htmlFor={id("class")}>
          <Select id={id("class")} required value={l.classId} onChange={(e) => edit({ classId: e.target.value })}>
            <option value="" disabled>Pick a class</option>
            {classes.map((x) => <option key={x.id} value={x.id} disabled={!canPick(x)}>{x.name} · {money(x.feeCents)}{canPick(x) ? "" : " · full"}</option>)}
          </Select>
        </Field>
        {horses.length > 0 && (
          <Field label="Horse" htmlFor={id("horse")} hint="Or pick Another horse and type its name.">
            <Select id={id("horse")} value={l.horse} onChange={(e) => edit({ horse: e.target.value })}><HorseOptions horses={horses.map((h) => ({ id: h.id, name: h.label }))} /><option value="">Another horse (type the name)</option></Select>
          </Field>
        )}
        {!l.horse && <Field label={horses.length ? "Another horse's name" : "Horse's name"} htmlFor={id("horse-name")} hint="As it should show on the draw."><TextInput id={id("horse-name")} maxLength={120} autoComplete="off" required={!horses.length} value={l.horseName} onChange={(e) => edit({ horseName: e.target.value })} /></Field>}
        <Field label="Rider" htmlFor={id("rider")} hint="As it should show on the draw."><TextInput id={id("rider")} maxLength={120} autoComplete="name" value={l.rider} onChange={(e) => edit({ rider: e.target.value })} /></Field>
        {c?.team && <Field label="You are the" htmlFor={id("role")}><Select id={id("role")} value={l.role} onChange={(e) => edit({ role: e.target.value })}><option value="">Not set</option><option value="header">Header</option><option value="heeler">Heeler</option></Select></Field>}
        <Field label="Start preference" htmlFor={id("pref")}><Select id={id("pref")} value={l.pref} onChange={(e) => edit({ pref: e.target.value })}><option value="none">No preference</option><option value="early">Early</option><option value="middle">Middle</option><option value="late">Late</option></Select></Field>
        <Field label="Note for the office (optional)" htmlFor={id("notes")}><TextInput id={id("notes")} maxLength={500} value={l.notes} onChange={(e) => edit({ notes: e.target.value })} /></Field>
      </div>
      {notes.length > 0 && <ul className="grid gap-0.5 text-[15px]" aria-label="Good to know">{notes.map((n) => <li key={n} className="flex gap-2"><Icon name="alert" size={16} className="mt-1 shrink-0 text-gold-ink" />{n}</li>)}</ul>}
      {drop && <Button variant="ghost" size="sm" className="justify-self-start" onClick={drop}>Take this entry out</Button>}
    </fieldset>
  );
}
