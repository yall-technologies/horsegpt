"use client";
import { useState, useTransition, type FormEvent } from "react";
import { money } from "@/lib/events-core";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { sendEntriesAction } from "../actions/send-entries";
import type { FormResult } from "../domain/form";
import { LineFields } from "./line-fields";
import { blankLine, cartTotal, sameAsLast, type CartClass, type CartHorse, type Line, type PastLine } from "../domain/entry-lines";

type Props = {
  event: { id: string; slug: string; terms: string | null }; classes: CartClass[]; horses: CartHorse[]; rider: string; max: number;
  pre: { classId: string | null; horseId: string | null }; last: { event: string; lines: PastLine[] } | null;
  riders?: string[]; enterWords?: string;
};

/** One entry by default; add as many as you like and send them together. */
export function EntryCart({ event, classes, horses, rider, max, pre, last, riders = [], enterWords = "" }: Props) {
  const usual = { horse: pre.horseId ?? horses[0]?.id ?? "", rider };
  const [lines, setLines] = useState<Line[]>([blankLine(0, { ...usual, classId: pre.classId ?? "" })]);
  const [next, setNext] = useState(1);
  const [agreed, setAgreed] = useState(false);
  const [result, setResult] = useState<FormResult>(null);
  const [busy, start] = useTransition();
  const again = last ? sameAsLast(last.lines, classes, horses, next).slice(0, max) : [];
  // A registration number belongs to one horse and an age to one rider, so neither outlives a change of either.
  const edit = (key: number, patch: Partial<Line>) => setLines((all) => all.map((l) => (l.key === key ? {
    ...l, ...("horse" in patch || "horseName" in patch ? { regNumber: "" } : {}), ...("rider" in patch ? { riderAge: "" } : {}), ...patch,
  } : l)));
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
      <datalist id="en-riders">{[...new Set([rider, ...riders].filter(Boolean))].map((r) => <option key={r} value={r} />)}</datalist>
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
      {enterWords && <p className="text-[14px] text-muted long-text">By sending you agree: {enterWords}</p>}
      {result && <p role={result.ok ? "status" : "alert"} className={cx("flex items-start gap-2 rounded-[12px] border px-3 py-2 font-semibold", result.ok ? "border-ok-line bg-ok-soft" : "border-error-line bg-error-soft")}>
        <Icon name={result.ok ? "check" : "alert"} className="mt-0.5 shrink-0" />{result.message}</p>}
    </form>
  );
}
