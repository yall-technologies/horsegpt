"use client";
import { useId, useState } from "react";
import Link from "next/link";
import { Field, Select } from "@/components/care/fields";
import { NumberField } from "@/components/care/number-field";
import { numberIn } from "@/lib/read-number";
import { Badge } from "@core/ui";
import { bcsFromAreas, BODY_SOURCES, CNS, cnsAdvice, estimateWeight, HENNEKE, HENNEKE_AREAS, MEASURE_STEPS, type AgeBand, type HennekeArea } from "@/lib/body-measure";

const f = (n: number) => n.toLocaleString("en-US");
// Wide, so estimateWeight can say what is wrong with a measurement that is only off.
const TAPE = { min: 5, max: 400 };
const card = "grid content-start gap-3 rounded-[16px] border border-line bg-card p-4 md:p-6";

function WeightTape({ unit }: { unit: "lb" | "kg" }) {
  const id = useId();
  const [u, setU] = useState<"in" | "cm">(unit === "kg" ? "cm" : "in");
  const [g, setG] = useState(""); const [l, setL] = useState(""); const [band, setBand] = useState<AgeBand>("adult");
  const girth = numberIn(g, TAPE), length = numberIn(l, TAPE);
  const r = Number.isNaN(girth) || Number.isNaN(length) ? null : estimateWeight(girth, length, u, band);
  return (
    <section aria-label="Weight tape" className={card} id="weight">
      <h2 className="text-[19px]">Weight tape</h2>
      <ol className="list-decimal pl-6 text-[15.5px]">{MEASURE_STEPS.map((s) => <li key={s}>{s}</li>)}</ol>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Measure in" htmlFor={`${id}-u`}><Select id={`${id}-u`} value={u} onChange={(e) => setU(e.target.value as "in" | "cm")}><option value="in">Inches</option><option value="cm">Centimeters</option></Select></Field>
        <Field label="Age" htmlFor={`${id}-b`} hint="Foals under 6 months and miniatures: a tape does not work well. Ask your vet."><Select id={`${id}-b`} value={band} onChange={(e) => setBand(e.target.value as AgeBand)}><option value="adult">Mature horse (2 years and up)</option><option value="yearling">Yearling</option><option value="weanling">Weanling</option></Select></Field>
        <NumberField id={`${id}-g`} label={`Heart girth (${u})`} value={g} set={setG} range={TAPE} placeholder={u === "in" ? "72" : "183"} />
        <NumberField id={`${id}-l`} label={`Body length (${u})`} value={l} set={setL} range={TAPE} placeholder={u === "in" ? "64" : "163"} />
      </div>
      {r && (r.ok ? (
        <div className="grid gap-2 rounded-[12px] border border-line bg-side p-3" aria-live="polite">
          <p className="text-[22px] font-bold" data-testid="weight-result">About {unit === "kg" ? `${f(r.kg)} kg` : `${f(r.lb)} lb`} <span className="text-[16px] font-normal text-muted">({unit === "kg" ? `${f(r.lb)} lb` : `${f(r.kg)} kg`})</span></p>
          <ul className="list-disc pl-6 text-[15px]">{r.notes.map((n) => <li key={n}>{n}</li>)}</ul>
          <p className="text-[15px]">Use this in the <Link href="/tools/ration">feed ration calculator</Link>.</p>
        </div>
      ) : <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft p-3">{r.error}</p>)}
    </section>
  );
}

function Bcs() {
  const id = useId();
  const [s, setS] = useState<Partial<Record<HennekeArea, number>>>({});
  const res = bcsFromAreas(s);
  return (
    <section aria-label="Body condition score" className={card} id="bcs">
      <h2 className="text-[19px]">Body condition score (1 to 9)</h2>
      <p className="text-[15.5px] text-muted">Look at and feel six places on the horse, pick what matches best for each, and it averages them (the Henneke scale). A score of 5 is ideal for most horses.</p>
      {HENNEKE_AREAS.map((a) => (
        <Field key={a} label={`${HENNEKE[a].label}: ${HENNEKE[a].look}`} htmlFor={`${id}-${a}`}>
          <Select id={`${id}-${a}`} value={s[a] ?? ""} onChange={(e) => setS({ ...s, [a]: e.target.value ? Number(e.target.value) : undefined })}>
            <option value="">Not scored</option>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => {
              const step = HENNEKE[a].steps.find((x) => x.score === n);
              return <option key={n} value={n}>{n}{step ? `: ${step.text}` : " (between)"}</option>;
            })}
          </Select>
        </Field>
      ))}
      {res && (
        <div className="grid gap-1 rounded-[12px] border border-line bg-side p-3" aria-live="polite">
          <p className="flex flex-wrap items-center gap-2 text-[22px] font-bold" data-testid="bcs-result">Score {res.score} <Badge tone={res.tone === "ok" ? "ok" : res.tone === "warn" ? "warn" : "danger"}>{res.name}</Badge></p>
          <p>{res.plain}</p>
          {res.counted < 6 && <p className="text-[15px] text-muted">Only {res.counted} of 6 places scored. Score all six for a better answer.</p>}
        </div>
      )}
    </section>
  );
}

function Cresty() {
  const [n, setN] = useState<number | null>(null);
  const a = n == null ? null : cnsAdvice(n);
  return (
    <section aria-label="Cresty neck score" className={card} id="crest">
      <h2 className="text-[19px]">Cresty neck score (0 to 5)</h2>
      <p className="text-[15.5px] text-muted">A thick, hard crest along the top of the neck is an early sign of insulin trouble. Feel it with your hand and pick the closest description.</p>
      <div role="radiogroup" aria-label="Cresty neck score" className="grid gap-2">
        {CNS.map((c) => (
          <label key={c.score} className="flex min-h-14 cursor-pointer items-start gap-3 rounded-[12px] border-[1.5px] border-line p-3 has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
            <input type="radio" name="cns" className="mt-1 h-5 w-5" checked={n === c.score} onChange={() => setN(c.score)} />
            <span><span className="font-bold">{c.score}</span>: {c.text}</span>
          </label>
        ))}
      </div>
      {a && <p className={`rounded-[12px] border p-3 ${a.risk ? "border-gold-line bg-gold-soft" : "border-line bg-side"}`} aria-live="polite" data-testid="cns-result">{a.plain}</p>}
    </section>
  );
}

export function WeightTools({ unit }: { unit: "lb" | "kg" }) {
  return (
    <div className="grid max-w-3xl gap-5">
      <nav aria-label="On this page" className="flex flex-wrap gap-2 text-[15.5px]">
        <a href="#weight" className="inline-flex min-h-11 items-center rounded-[12px] border border-line px-3">Weight tape</a>
        <a href="#bcs" className="inline-flex min-h-11 items-center rounded-[12px] border border-line px-3">Body condition</a>
        <a href="#crest" className="inline-flex min-h-11 items-center rounded-[12px] border border-line px-3">Cresty neck</a>
      </nav>
      <WeightTape unit={unit} />
      <Bcs />
      <Cresty />
      <details className="text-[14.5px] text-muted"><summary className="min-h-11 cursor-pointer py-2 font-semibold text-teal">Where the numbers come from</summary>
        <ul className="grid gap-2 pl-5">{BODY_SOURCES.map((s) => <li key={s.href}><a href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a>. {s.supports} <span>({s.checked})</span></li>)}</ul>
      </details>
      <p className="text-[14.5px] text-muted">Guides only. A scale is the best weight, and a vet is the best judge of condition.</p>
    </div>
  );
}
