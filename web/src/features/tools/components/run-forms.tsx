"use client";
import { useId, useState } from "react";
import { saveRunAction } from "../actions/save-run";
import { updateRunAction } from "../actions/update-run";
import { LONGEST } from "../domain/form";
import { Field, FormNote, Select, TextArea, TextInput } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { keepTyped } from "@core/ui/keep-typed";
import { PATTERNS, divisionBands, divisionFor, formatMs, parseTime } from "../domain/runs";
import { useToolsRules } from "./tools-rules";
import { useToolAction } from "./use-tool-action";

export type EditableRun = {
  id: string; horseId: string | null; date: string; ms: number; splits: number[] | null; pattern: string | null; eventName: string | null; notes: string | null;
};

// Type in a run from a show (or one timed on another clock), or fix a saved one.
export function RunForm({ horses, today, run }: { horses: { id: string; name: string }[]; today: string; run?: EditableRun }) {
  const id = useId();
  const [formKey, setFormKey] = useState(0);
  const [result, action, pending] = useToolAction(run ? updateRunAction : saveRunAction, () => { if (!run) setFormKey((k) => k + 1); });
  const pattern = run ? run.pattern ?? "" : "barrels";
  return (
    <div className="grid gap-4">
      <form action={action} onSubmit={keepTyped(action)} className="grid gap-4" key={formKey}>
        {run ? <input type="hidden" name="id" value={run.id} /> : <input type="hidden" name="source" value="manual" />}
        <div className="grid items-start gap-4 md:grid-cols-2">
          <Field label="Time in seconds" htmlFor={`${id}-t`} hint="For example 15.432 or 1:02.50">
            <TextInput id={`${id}-t`} name="time" inputMode="decimal" defaultValue={run ? formatMs(run.ms) : ""} required autoComplete="off" aria-describedby={`${id}-t-hint`} />
          </Field>
          <Field label="Pattern" htmlFor={`${id}-p`}>
            <Select id={`${id}-p`} name="pattern" defaultValue={pattern}>
              {PATTERNS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              {run && !PATTERNS.some((p) => p.key === pattern) && <option value={pattern}>{pattern || "No pattern"}</option>}
            </Select>
          </Field>
          <Field label="Horse" htmlFor={`${id}-h`}>
            <Select id={`${id}-h`} name="horse" defaultValue={run ? run.horseId ?? "" : horses[0]?.id ?? ""}>
              <HorseOptions horses={horses} />
              <option value="">No horse (or not on my list)</option>
              {run?.horseId && !horses.some((h) => h.id === run.horseId) && <option value={run.horseId}>A horse no longer on your list</option>}
            </Select>
          </Field>
          <Field label="Date" htmlFor={`${id}-d`}><TextInput id={`${id}-d`} name="date" type="date" defaultValue={run?.date ?? today} max={today} required /></Field>
          <Field label="Where (optional)" htmlFor={`${id}-e`} hint="Show, jackpot or arena name."><TextInput id={`${id}-e`} name="event" defaultValue={run?.eventName ?? ""} maxLength={LONGEST.event} aria-describedby={`${id}-e-hint`} /></Field>
          <Field label="Split times (optional)" htmlFor={`${id}-s`} hint="Seconds for each part, with commas: 3.2, 4.5, 4.6, 3.1. They must add up to the time.">
            <TextInput id={`${id}-s`} name="splits" defaultValue={run?.splits?.map((s) => formatMs(s)).join(", ") ?? ""} autoComplete="off" aria-describedby={`${id}-s-hint`} />
          </Field>
        </div>
        <Field label="Notes (optional)" htmlFor={`${id}-n`}><TextArea id={`${id}-n`} name="notes" defaultValue={run?.notes ?? ""} maxLength={LONGEST.notes} rows={2} /></Field>
        <Button type="submit" variant="primary" disabled={pending} className="justify-self-start">{pending ? "Saving…" : run ? "Save changes" : "Save run"}</Button>
      </form>
      <FormNote result={result ? { ok: result.ok, message: result.message } : null} />
    </div>
  );
}

const DIVISIONS = ["3", "4", "5"] as const;
type Divisions = (typeof DIVISIONS)[number];
/** Seconds between divisions when the member picks one gap for all of them. */
const GAPS = { half: 0.5, full: 1 };
type Gap = "usual" | keyof typeof GAPS;

// "Which D am I in?" from the fastest time of the class.
export function DivisionCalc({ myBestMs }: { myBestMs: number | null }) {
  const id = useId();
  const rules = useToolsRules();
  const [fast, setFast] = useState("");
  const [mine, setMine] = useState(myBestMs ? formatMs(myBestMs) : "");
  const [divs, setDivs] = useState<Divisions>("4");
  const [gap, setGap] = useState<Gap>("usual");
  const splits = gap === "usual" ? rules.splits[divs] : rules.splits[divs].map(() => GAPS[gap]);
  const f = parseTime(fast);
  const m = parseTime(mine);
  const bands = f ? divisionBands(f, splits) : null;
  const d = f && m ? divisionFor(m, f, splits) : null;
  return (
    <div className="grid gap-4">
      <div className="grid items-end gap-4 sm:grid-cols-2">
        <Field label="Fastest time of the class (the 1D time)" htmlFor={`${id}-f`}><TextInput id={`${id}-f`} inputMode="decimal" value={fast} onChange={(e) => setFast(e.target.value)} autoComplete="off" /></Field>
        <Field label="Your time" htmlFor={`${id}-m`}><TextInput id={`${id}-m`} inputMode="decimal" value={mine} onChange={(e) => setMine(e.target.value)} autoComplete="off" /></Field>
      </div>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field label="Divisions" htmlFor={`${id}-d`}>
          <Select id={`${id}-d`} value={divs} onChange={(e) => setDivs(DIVISIONS.find((v) => v === e.target.value) ?? "4")}>{DIVISIONS.map((v) => <option key={v} value={v}>{v}D</option>)}</Select>
        </Field>
        <Field label="Split between divisions" htmlFor={`${id}-s`} hint="Check the event's rules.">
          <Select id={`${id}-s`} value={gap} onChange={(e) => setGap(e.target.value === "half" || e.target.value === "full" ? e.target.value : "usual")} aria-describedby={`${id}-s-hint`}>
            <option value="usual">Usual for this many divisions</option><option value="half">Half a second (0.5 s)</option><option value="full">One second (1.0 s)</option>
          </Select>
        </Field>
      </div>
      <p className="text-[15px] text-muted"><span>Seconds between divisions:</span> <span className="num">{splits.join(", ")}</span></p>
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
