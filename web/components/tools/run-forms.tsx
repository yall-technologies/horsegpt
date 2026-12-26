"use client";
import { useId, useState } from "react";
import { saveRunAction } from "@/app/(app)/tools/actions";
import { Field, FormNote, Select, TextArea, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { PATTERNS, divisionBands, divisionFor, formatMs, parseTime } from "@/lib/tools/runs";
import { useToolAction } from "./use-tool-action";
import { HorseOptions } from "@/components/horses/horse-options";

// Type in a run from a show (or one timed on another clock).
export function ManualRunForm({ horses, today }: { horses: { id: string; name: string }[]; today: string }) {
  const id = useId();
  const [formKey, setFormKey] = useState(0);
  const [result, action, pending] = useToolAction(saveRunAction, () => setFormKey((k) => k + 1));
  return (
    <form action={action} className="grid gap-4" key={formKey}>
      <input type="hidden" name="source" value="manual" />
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Time in seconds" htmlFor={`${id}-t`} hint="For example 15.432 or 1:02.50">
          <TextInput id={`${id}-t`} name="time" inputMode="decimal" required autoComplete="off" aria-describedby={`${id}-t-hint`} />
        </Field>
        <Field label="Pattern" htmlFor={`${id}-p`}>
          <Select id={`${id}-p`} name="pattern" defaultValue="barrels">{PATTERNS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}</Select>
        </Field>
        <Field label="Horse" htmlFor={`${id}-h`}>
          <Select id={`${id}-h`} name="horse" defaultValue={horses[0]?.id ?? ""}>
            <HorseOptions horses={horses} />
            <option value="">No horse (or not on my list)</option>
          </Select>
        </Field>
        <Field label="Date" htmlFor={`${id}-d`}><TextInput id={`${id}-d`} name="date" type="date" defaultValue={today} max={today} required /></Field>
        <Field label="Where (optional)" htmlFor={`${id}-e`} hint="Show, jackpot or arena name."><TextInput id={`${id}-e`} name="event" maxLength={120} aria-describedby={`${id}-e-hint`} /></Field>
        <Field label="Split times (optional)" htmlFor={`${id}-s`} hint="Seconds for each part, with commas: 3.2, 4.5, 4.6, 3.1. They must add up to the time.">
          <TextInput id={`${id}-s`} name="splits" autoComplete="off" aria-describedby={`${id}-s-hint`} />
        </Field>
      </div>
      <Field label="Notes (optional)" htmlFor={`${id}-n`}><TextArea id={`${id}-n`} name="notes" maxLength={2000} rows={2} /></Field>
      <Button type="submit" variant="primary" disabled={pending} className="justify-self-start">{pending ? "Saving…" : "Save run"}</Button>
      <FormNote result={result ? { ok: result.ok, message: result.message } : null} />
    </form>
  );
}

// "Which D am I in?" from the fastest time of the class.
export function DivisionCalc({ myBestMs }: { myBestMs: number | null }) {
  const id = useId();
  const [fast, setFast] = useState("");
  const [mine, setMine] = useState(myBestMs ? formatMs(myBestMs) : "");
  const [divs, setDivs] = useState("4");
  const [step, setStep] = useState("500");
  const f = parseTime(fast);
  const m = parseTime(mine);
  const bands = f ? divisionBands(f, Number(divs), Number(step)) : null;
  const d = f && m ? divisionFor(m, f, Number(divs), Number(step)) : null;
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Fastest time of the class (the 1D time)" htmlFor={`${id}-f`}><TextInput id={`${id}-f`} inputMode="decimal" value={fast} onChange={(e) => setFast(e.target.value)} autoComplete="off" /></Field>
        <Field label="Your time" htmlFor={`${id}-m`}><TextInput id={`${id}-m`} inputMode="decimal" value={mine} onChange={(e) => setMine(e.target.value)} autoComplete="off" /></Field>
        <Field label="Divisions" htmlFor={`${id}-d`}>
          <Select id={`${id}-d`} value={divs} onChange={(e) => setDivs(e.target.value)}>{["3", "4", "5"].map((v) => <option key={v} value={v}>{v}D</option>)}</Select>
        </Field>
        <Field label="Split between divisions" htmlFor={`${id}-s`} hint="Most barrel races split at half a second. Check the event's rules.">
          <Select id={`${id}-s`} value={step} onChange={(e) => setStep(e.target.value)} aria-describedby={`${id}-s-hint`}>
            <option value="500">Half a second (0.5 s)</option><option value="1000">One second (1.0 s)</option>
          </Select>
        </Field>
      </div>
      <div role="status" aria-live="polite" className={cx("rounded-[14px] border p-4", bands ? "border-[#B9D8BF] bg-ok-soft" : "border-line bg-side text-muted")}>
        {!bands ? "Type the fastest time of the class to see each division's times." : (
          <>
            {m !== null && <p className="mb-2 text-[20px] font-bold">{d ? `${formatMs(m)} s lands in the ${d}D.` : `${formatMs(m)} s is faster than the fastest time you typed.`}</p>}
            <ul className="grid gap-1">
              {bands.map((b) => (
                <li key={b.d} className={cx("num flex justify-between gap-3", d === b.d && "font-bold")}>
                  <span>{b.d}D</span><span>{formatMs(b.from)}{b.to !== null ? ` to ${formatMs(b.to)}` : " and slower"}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
