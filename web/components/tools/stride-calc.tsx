"use client";
import { useId, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { cx } from "@/components/ui/cx";
import { STRIDE_FT, metersToFeet, strideCount, type StrideSize } from "@/lib/tools/strides";
import { ftToM, num, type Units } from "@/lib/units-system";

// Course walk: type the distance (or count your walking steps) and see the strides.
export function StrideCalc({ units }: { units: Units }) {
  const id = useId();
  const metric = units === "metric";
  const [how, setHow] = useState<"measured" | "steps">("measured");
  const [dist, setDist] = useState("");
  const [steps, setSteps] = useState("");
  const [step, setStep] = useState(metric ? "1" : "3");
  const [size, setSize] = useState<StrideSize>("horse");
  const v = (s: string) => (s.trim() ? Number(s) : NaN);
  const raw = how === "measured" ? v(dist) : v(steps) * v(step);
  const ft = metric ? metersToFeet(raw) : raw;
  const r = strideCount(ft, size);
  const len = (f: number) => (metric ? `${num(ftToM(f), 1)} m` : `${num(f, 1)} ft`);
  return (
    <div className="grid gap-4">
      <fieldset>
        <legend className="mb-2 font-semibold">How did you measure?</legend>
        <div className="flex flex-wrap gap-2">
          {([["measured", metric ? "Tape or wheel (metres)" : "Tape or wheel (feet)"], ["steps", "Walking steps"]] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={how === k} onClick={() => setHow(k)}
              className={cx("min-h-12 rounded-[12px] border-[1.5px] px-4 font-semibold", how === k ? "border-teal bg-teal text-white" : "border-line bg-card hover:bg-soft")}>{label}</button>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        {how === "measured" ? (
          <Field label={`Distance between the fences (${metric ? "m" : "ft"})`} htmlFor={`${id}-d`} hint="From the back of the first fence to the front of the next, on the line you'll ride.">
            <TextInput id={`${id}-d`} type="number" inputMode="decimal" min="0" step="any" value={dist} onChange={(e) => setDist(e.target.value)} aria-describedby={`${id}-d-hint`} />
          </Field>
        ) : (
          <>
            <Field label="Number of walking steps" htmlFor={`${id}-s`}><TextInput id={`${id}-s`} type="number" inputMode="numeric" min="0" value={steps} onChange={(e) => setSteps(e.target.value)} /></Field>
            <Field label={`Your step length (${metric ? "m" : "ft"})`} htmlFor={`${id}-l`} hint={metric ? "Many riders practise a 1 m step. Measure yours once with a tape." : "Many riders practise a 3 ft step (4 steps = one 12 ft stride). Measure yours once."}>
              <TextInput id={`${id}-l`} type="number" inputMode="decimal" min="0" step="any" value={step} onChange={(e) => setStep(e.target.value)} aria-describedby={`${id}-l-hint`} />
            </Field>
          </>
        )}
        <Field label="Horse or pony" htmlFor={`${id}-z`}>
          <select id={`${id}-z`} className="input min-h-14 text-[16.5px] md:min-h-12 md:text-base" value={size} onChange={(e) => setSize(e.target.value as StrideSize)}>
            {(Object.keys(STRIDE_FT) as StrideSize[]).map((k) => <option key={k} value={k}>{STRIDE_FT[k].label}</option>)}
          </select>
        </Field>
      </div>
      <div role="status" aria-live="polite" data-testid="stride-answer"
        className={cx("rounded-[14px] border p-4", !r ? "border-line bg-side text-muted" : r.fit === "right" ? "border-[#B9D8BF] bg-ok-soft" : r.fit === "too_close" || r.fit === "too_far" ? "border-[#E7B8B1] bg-error-soft" : "border-gold-line bg-gold-soft")}>
        {!r ? "Type the distance to see how many strides it rides." : (
          <>
            <p className="num text-[26px] font-bold">{r.strides > 0 && r.fit !== "too_far" ? `${r.strides} ${r.strides === 1 ? "stride" : "strides"}` : "Check this line"}</p>
            <p>{len(ft)} measured. {r.words}</p>
            {r.strides > 0 && r.fit !== "too_far" && <p className="mt-1 text-[15px]">A normal {r.strides}-stride for this size is {len(r.idealFt)}.</p>}
          </>
        )}
      </div>
      <details className="rounded-[14px] border border-line bg-card p-4" open>
        <summary className="min-h-11 cursor-pointer font-semibold">Standard distances: {STRIDE_FT[size].label}</summary>
        <table className="mt-2 w-full text-left text-[15px]">
          <thead><tr><th scope="col" className="py-1">Strides</th><th scope="col" className="py-1">Distance</th></tr></thead>
          <tbody>
            {(r?.table ?? strideCount(100, size)!.table).slice(0, 6).map((row) => (
              <tr key={row.strides} className={cx("border-t border-line", r?.strides === row.strides && "font-bold")}><td className="py-1">{row.strides}</td><td className="py-1 num">{len(row.ft)}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-[14px] text-muted">Based on a 12 ft horse canter stride with about 6 ft for landing and 6 ft for take-off (the usual US hunter/jumper figures). Ponies use shorter strides by size. Indoor arenas, deep footing and green horses ride shorter; outside courses and big galloping horses ride longer.</p>
      </details>
    </div>
  );
}
