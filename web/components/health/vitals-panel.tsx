"use client";
import { useEffect, useId, useState, useTransition, type ComponentProps } from "react";
import { Sheet } from "@/components/care/sheet";
import { useSubmit } from "./use-submit";
import { deleteVitalsAction, saveVitalsAction, type ActionResult } from "@/app/(app)/health/actions";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui/button";
import { longDate } from "@/lib/care-dates";
import { AGE_GROUPS, ATTITUDE_WORDS, DP_WORDS, FEET, examFlags, GUM_WORDS, GUT_WORDS, QUADS, vitalSpec, type AgeGroup, type Reading, type VitalRanges } from "@/lib/vitals";
import type { TempUnit, WeightUnit } from "@/lib/units";

// Log vitals and weight (any of the five numbers), and the list of readings with remove.
export function VitalsForm({ horseId, today, temp, weight, age = "adult", ranges, onDone }: { horseId: string; today: string; temp: TempUnit; weight: WeightUnit; age?: AgeGroup; ranges?: VitalRanges; onDone?: (message: string) => void }) {
  const { result, pending, onSubmit } = useSubmit((fd) => saveVitalsAction(null, fd), onDone ? (r) => onDone(r.message) : undefined);
  const id = useId();
  const [ageNow, setAgeNow] = useState<AgeGroup>(age);
  const t = vitalSpec("temp", ageNow, ranges), p = vitalSpec("pulse", ageNow, ranges), r = vitalSpec("resp", ageNow, ranges), b = vitalSpec("bcs", ageNow, ranges);
  return (
    <form onSubmit={onSubmit} className="grid gap-4" aria-label="Log vitals and weight">
      <input type="hidden" name="horse" value={horseId} />
      <p className="text-muted">Fill in what you measured. Leave the rest empty.</p>
      <Field label="Age group for the usual ranges" htmlFor={`${id}-age`} hint="Taken from the horse's foal year. Pick Newborn for a foal under about a week.">
        <Select id={`${id}-age`} name="age" value={ageNow} onChange={(e) => setAgeNow(e.target.value as AgeGroup)} aria-describedby={`${id}-age-hint`}>
          {AGE_GROUPS.map((a) => <option key={a.key} value={a.key}>{a.label} ({a.words})</option>)}
        </Select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Day" htmlFor={`${id}-date`}><TextInput id={`${id}-date`} name="date" type="date" defaultValue={today} max={today} required /></Field>
        <Field label="Temperature" htmlFor={`${id}-temp`} hint={`Usual: ${t.low} to ${t.high} °F`}>
          <div className="flex gap-2">
            <TextInput id={`${id}-temp`} name="temp" inputMode="decimal" autoComplete="off" aria-describedby={`${id}-temp-hint`} className="min-w-0 flex-1" />
            <Select name="tempUnit" defaultValue={temp} aria-label="Temperature unit" className="w-24"><option value="F">°F</option><option value="C">°C</option></Select>
          </div>
        </Field>
        <Field label="Pulse" htmlFor={`${id}-pulse`} hint={`Beats a minute. Usual: ${p.low} to ${p.high}`}>
          <TextInput id={`${id}-pulse`} name="pulse" inputMode="numeric" autoComplete="off" aria-describedby={`${id}-pulse-hint`} />
        </Field>
        <Field label="Breathing" htmlFor={`${id}-resp`} hint={`Breaths a minute. Usual: ${r.low} to ${r.high}`}>
          <TextInput id={`${id}-resp`} name="resp" inputMode="numeric" autoComplete="off" aria-describedby={`${id}-resp-hint`} />
        </Field>
        <Field label="Weight" htmlFor={`${id}-weight`}>
          <div className="flex gap-2">
            <TextInput id={`${id}-weight`} name="weight" inputMode="decimal" autoComplete="off" className="min-w-0 flex-1" />
            <Select name="weightUnit" defaultValue={weight} aria-label="Weight unit" className="w-24"><option value="lb">lb</option><option value="kg">kg</option></Select>
          </div>
        </Field>
        <Field label="Body score" htmlFor={`${id}-bcs`} hint={`1 (very thin) to 9 (very heavy). Usual: ${b.low} to ${b.high}`}>
          <TextInput id={`${id}-bcs`} name="bcs" inputMode="decimal" autoComplete="off" aria-describedby={`${id}-bcs-hint`} />
        </Field>
      </div>
      <details className="rounded-[16px] border border-line bg-card p-3">
        <summary className="min-h-12 cursor-pointer py-3 text-[18px] font-semibold">Full exam (gut sounds, gums, feet, manure and more)</summary>
        <div className="mt-3 grid gap-4">
          <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="mb-1 font-semibold">Gut sounds, listen about one minute at each spot</legend>
            {QUADS.map((q) => (
              <Field key={q.key} label={q.label} htmlFor={`${id}-gut-${q.key}`}>
                <Select id={`${id}-gut-${q.key}`} name={`gut_${q.key}`} defaultValue=""><option value="">Not checked</option>{(["normal", "reduced", "absent", "increased"] as const).map((g) => <option key={g} value={g}>{GUT_WORDS[g]}</option>)}</Select>
              </Field>
            ))}
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Gum color" htmlFor={`${id}-gums`}><Select id={`${id}-gums`} name="gums" defaultValue=""><option value="">Not checked</option>{(Object.keys(GUM_WORDS) as (keyof typeof GUM_WORDS)[]).map((g) => <option key={g} value={g}>{GUM_WORDS[g]}</option>)}</Select></Field>
            <Field label="Gum refill time" htmlFor={`${id}-crt`} hint="Seconds for the pink to come back after a press. Usual: 2 or less"><TextInput id={`${id}-crt`} name="crt" inputMode="decimal" autoComplete="off" aria-describedby={`${id}-crt-hint`} /></Field>
            <Field label="Skin pinch" htmlFor={`${id}-skin`} hint="Seconds for the skin to flatten on the shoulder. Usual: 2 or less"><TextInput id={`${id}-skin`} name="skin" inputMode="decimal" autoComplete="off" aria-describedby={`${id}-skin-hint`} /></Field>
          </div>
          <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="mb-1 font-semibold">Pulse at the ankle of each foot</legend>
            {FEET.map((ft) => (
              <Field key={ft.key} label={ft.label} htmlFor={`${id}-dp-${ft.key}`}>
                <Select id={`${id}-dp-${ft.key}`} name={`dp_${ft.key}`} defaultValue=""><option value="">Not checked</option>{(["normal", "strong", "bounding"] as const).map((g) => <option key={g} value={g}>{DP_WORDS[g]}</option>)}</Select>
              </Field>
            ))}
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Manure" htmlFor={`${id}-man`}><Select id={`${id}-man`} name="manure" defaultValue=""><option value="">Not checked</option><option value="normal">Normal</option><option value="dry">Dry and hard</option><option value="loose">Loose</option><option value="none">None</option></Select></Field>
            <Field label="Eating" htmlFor={`${id}-eat`}><Select id={`${id}-eat`} name="eating" defaultValue=""><option value="">Not checked</option><option value="normal">Normal</option><option value="less">Less than usual</option><option value="none">Not eating</option></Select></Field>
            <Field label="Drinking" htmlFor={`${id}-wat`}><Select id={`${id}-wat`} name="water" defaultValue=""><option value="">Not checked</option><option value="normal">Normal</option><option value="less">Less than usual</option><option value="more">More than usual</option><option value="none">Not drinking</option></Select></Field>
            <Field label="Attitude" htmlFor={`${id}-att`}><Select id={`${id}-att`} name="attitude" defaultValue=""><option value="">Not checked</option>{(Object.keys(ATTITUDE_WORDS) as (keyof typeof ATTITUDE_WORDS)[]).map((g) => <option key={g} value={g}>{ATTITUDE_WORDS[g]}</option>)}</Select></Field>
          </div>
        </div>
      </details>
      <Field label="Note" htmlFor={`${id}-note`}><TextInput id={`${id}-note`} name="note" maxLength={300} autoComplete="off" /></Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving..." : "Save reading"}</Button>
      </div>
      <Note r={result} />
    </form>
  );
}

export function ReadingList({ readings, horseId }: { readings: Reading[]; horseId: string }) {
  const [result, setResult] = useState<ActionResult>(null);
  const [pending, start] = useTransition();
  const parts = (r: Reading) => [
    r.temp != null ? `${r.temp} °F` : null, r.pulse != null ? `pulse ${r.pulse}` : null, r.resp != null ? `${r.resp} breaths` : null,
    r.weight != null ? `${r.weight} lb` : null, r.bcs != null ? `body score ${r.bcs}` : null,
    r.exam ? `full exam${examFlags(r.exam).length ? ` (${examFlags(r.exam).length} to watch)` : ""}` : null,
  ].filter(Boolean).join(" · ");
  return (
    <div className="grid gap-2">
      <ul className="grid gap-2">
        {readings.slice(0, 12).map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[12px] border border-line bg-card px-3 py-2">
            <span className="num font-semibold">{longDate(r.date)}</span>
            <span className="min-w-0 flex-1 long-text">{parts(r)}{r.note ? ` · ${r.note}` : ""}</span>
            <Button variant="ghost" size="sm" disabled={pending} aria-label={`Remove the reading from ${longDate(r.date)}`}
              onClick={() => start(async () => { try { setResult(await deleteVitalsAction(r.id, horseId)); } catch { setResult({ ok: false, message: "No signal. Nothing was removed." }); } })}>Remove</Button>
          </li>
        ))}
      </ul>
      <Note r={result} />
    </div>
  );
}

// "Log vitals or weight" in a sheet (design row 162): after a save the sheet closes and the result shows as a short
// message at the top of the page for 6 seconds.
export function VitalsSheet({ label, title, form }: { label: string; title: string; form: Omit<ComponentProps<typeof VitalsForm>, "onDone"> }) {
  const [n, setN] = useState(0);
  const [toast, setToast] = useState("");
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  return (
    <>
      <Sheet label={label} title={title} variant="primary" closeKey={n}>
        <VitalsForm {...form} onDone={(m) => { setN((x) => x + 1); setToast(m); }} />
      </Sheet>
      {toast && (
        <p role="status" data-testid="vitals-toast" className="fixed inset-x-4 top-4 z-50 mx-auto max-w-[560px] rounded-[14px] border border-line bg-card px-4 py-3 text-[16px] font-semibold text-ink shadow-[var(--shadow-pop)]">{toast}</p>
      )}
    </>
  );
}
