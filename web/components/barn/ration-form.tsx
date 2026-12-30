"use client";
import { useId, useState, useTransition } from "react";
import { rationToPlanAction, type ActionResult } from "@/app/(app)/barn/actions";
import { Field, Select } from "@/components/care/fields";
import { NumberField } from "@/components/care/number-field";
import { HORSE_LB, numberIn, rangeIn } from "@/lib/read-number";
import { Button, Icon } from "@core/ui";
import { TIMES, TIME_LABEL } from "@/lib/barn-shared";
import { RATION_SOURCES, ration, WORK, type Range, type Work } from "@/lib/ration";
import { kgToLb, lbToKg, type WeightUnit } from "@/lib/units";
import Link from "next/link";
import { NutrientCheck } from "./nutrient-check";
import { Note } from "./kit";
import { HorseOptions } from "@/components/horses/horse-options";

type Horse = { id: string; name: string };
const f = (n: number) => (Math.round(n * 10) / 10).toLocaleString("en-US");
const lbKg = (r: Range, unit: WeightUnit) => unit === "kg" ? `${f(lbToKg(r.low))} to ${f(lbToKg(r.high))} kg` : `${f(r.low)} to ${f(r.high)} lb`;
const gal = (r: Range, unit: WeightUnit) => unit === "kg" ? `${f(r.low * 3.785)} to ${f(r.high * 3.785)} liters` : `${f(r.low)} to ${f(r.high)} gallons`;

/** Daily forage, concentrate and water ranges for one horse, with an option to save them as a feed plan. */
export function RationForm({ horses, unit }: { horses: Horse[]; unit: WeightUnit }) {
  const id = useId();
  const [weight, setWeight] = useState("");
  const [work, setWork] = useState<Work>("light");
  const [hot, setHot] = useState(false);
  const [meals, setMeals] = useState(2);
  const [horse, setHorse] = useState(horses[0]?.id ?? "");
  const [times, setTimes] = useState<string[]>(["morning", "evening"]);
  const [at, setAt] = useState("0.5");
  const [note, setNote] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const range = unit === "kg" ? rangeIn(HORSE_LB, lbToKg) : HORSE_LB;
  const entered = numberIn(weight, range);
  const lb = unit === "kg" ? kgToLb(entered) : entered;
  const r = Number.isNaN(entered) ? null : ration({ weightLb: lb, work, hot, meals });
  const w = WORK.find((x) => x.key === work)!;
  return (
    <div className="grid max-w-3xl gap-5">
      <form className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-6" onSubmit={(e) => e.preventDefault()} aria-label="Horse details">
        <div className="grid gap-3 md:grid-cols-2">
          <NumberField id={`${id}-w`} label={`Body weight (${unit})`} value={weight} set={setWeight} range={range} placeholder={unit === "lb" ? "1000" : "450"}
            hint={<>{unit === "lb" ? "A weight tape is close enough. A mature horse is often 900 to 1,200 lb." : "A weight tape is close enough."} <Link href="/tools/weight">Estimate weight from a tape</Link></>} />
          <Field label="How hard does the horse work?" htmlFor={`${id}-k`} hint={w.hint}>
            <Select id={`${id}-k`} value={work} onChange={(e) => setWork(e.target.value as Work)}>{WORK.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</Select>
          </Field>
          <Field label="Meals a day" htmlFor={`${id}-m`}>
            <Select id={`${id}-m`} value={meals} onChange={(e) => setMeals(Number(e.target.value))}><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option></Select>
          </Field>
          <label className="flex min-h-14 items-center gap-3 self-end md:min-h-12"><input type="checkbox" className="h-5 w-5" checked={hot} onChange={(e) => setHot(e.target.checked)} />Hot weather (more water)</label>
        </div>
      </form>

      {weight.trim() === "" ? (
        <p className="rounded-[16px] border border-line bg-side p-4 text-muted">Enter the horse&apos;s weight to see the daily ranges.</p>
      ) : r && !r.ok ? (
        <p role="alert" className="flex items-start gap-2 rounded-[16px] border border-[#E7B8B1] bg-error-soft p-4"><Icon name="alert" className="mt-0.5 text-error" />{r.error}</p>
      ) : r && r.ok && (
        <section aria-label="Daily ranges" className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-6">
          <h2>Daily ranges</h2>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-[12px] border border-line bg-side p-3"><dt className="text-[15px] text-muted">Hay or other forage</dt><dd className="num text-[22px] font-bold" data-testid="forage">{lbKg(r.forageLb, unit)}</dd><dd className="text-[15px] text-muted">About {f(r.forageFlakes.low)} to {f(r.forageFlakes.high)} flakes. Each meal: {lbKg(r.mealForageLb, unit)}.</dd></div>
            <div className="rounded-[12px] border border-line bg-side p-3"><dt className="text-[15px] text-muted">Grain or concentrate</dt><dd className="num text-[22px] font-bold" data-testid="concentrate">{r.concentrateLb.high === 0 ? "None" : lbKg(r.concentrateLb, unit)}</dd><dd className="text-[15px] text-muted">{r.concentrateLb.low === 0 ? "Often none is needed. " : ""}{r.concentrateLb.high > 0 ? `Each meal: ${lbKg(r.mealConcentrateLb, unit)}.` : ""}</dd></div>
            <div className="rounded-[12px] border border-line bg-side p-3"><dt className="text-[15px] text-muted">Water</dt><dd className="num text-[22px] font-bold" data-testid="water">{gal(r.waterGal, unit)}</dd><dd className="text-[15px] text-muted">Fresh and always available.</dd></div>
            <div className="rounded-[12px] border border-line bg-side p-3"><dt className="text-[15px] text-muted">Plain salt</dt><dd className="num text-[22px] font-bold">{r.saltOz.low} to {r.saltOz.high} oz</dd><dd className="text-[15px] text-muted">Loose or a block, in reach.</dd></div>
          </dl>
          {r.warnings.length > 0 && <ul className="grid gap-2">{r.warnings.map((x) => <li key={x} className="flex items-start gap-2 rounded-[12px] border border-gold-line bg-gold-soft p-3 text-[15px]"><Icon name="alert" size={18} className="mt-0.5 shrink-0" />{x}</li>)}</ul>}
          <ul className="list-disc pl-6 text-[15px]">{r.notes.map((x) => <li key={x}>{x}</li>)}</ul>
        </section>
      )}

      {r && r.ok && <NutrientCheck weightLb={r.weightLb} work={work} meals={meals} horses={horses} unit={unit} />}

      {r && r.ok && (
        <section aria-label="Save as a feed plan" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-6">
          <h2>Save as a feed plan</h2>
          {horses.length === 0 ? <p className="text-muted">Add a horse first, then you can save this as its feed plan.</p> : (
            <>
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Horse" htmlFor={`${id}-h`}><Select id={`${id}-h`} value={horse} onChange={(e) => setHorse(e.target.value)}><HorseOptions horses={horses} /></Select></Field>
                <Field label="Aim for" htmlFor={`${id}-a`}><Select id={`${id}-a`} value={at} onChange={(e) => setAt(e.target.value)}><option value="0">Low end of the range</option><option value="0.5">Middle of the range</option><option value="1">High end of the range</option></Select></Field>
              </div>
              <fieldset className="flex flex-wrap gap-2"><legend className="mb-1 font-semibold">Feedings</legend>
                {TIMES.map((t) => (
                  <label key={t} className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-[12px] border-[1.5px] border-line px-3 has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
                    <input type="checkbox" className="h-5 w-5" checked={times.includes(t)} onChange={(e) => setTimes(e.target.checked ? [...times, t] : times.filter((x) => x !== t))} />{TIME_LABEL[t]}
                  </label>
                ))}
              </fieldset>
              <p className="text-[15px] text-muted">Adds each meal&apos;s hay and concentrate to the horse&apos;s plan. Existing items stay; remove any you don&apos;t want on the feed plans page.</p>
              <Note r={note} />
              <Button variant="primary" icon="check" disabled={pending} className="justify-self-start max-md:w-full"
                onClick={() => start(async () => setNote(await rationToPlanAction(horse, lb, work, meals, Number(at), times)))}>{pending ? "Saving..." : "Save as feed plan"}</Button>
            </>
          )}
        </section>
      )}
      <p className="text-[14.5px] text-muted">
        Our own calculator, built on ranges university extension services publish. A starting point, not a prescription. Read more:{" "}
        {RATION_SOURCES.map((s, i) => <span key={s.href}>{i > 0 && ", "}<a href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a></span>)}.
      </p>
    </div>
  );
}
