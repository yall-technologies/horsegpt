"use client";
import { useId, useState } from "react";
import { Field, Select } from "@/components/care/fields";
import { Badge, Icon } from "@/components/ui";
import { blanketAdvice, BLANKET_SOURCES, type AgeGroup, type Clip, type Condition } from "@/lib/blanket";
import { formatTemp, type TempUnit } from "@/lib/units";

type W = { tempF: number; windMph?: number | null; wet: boolean; highF?: number | null };

/** Blanket advice for the weather and one horse's traits. Works out live as the choices change. */
export function BlanketCard({ weather, tempUnit = "F" }: { weather: W | null; tempUnit?: TempUnit }) {
  const id = useId();
  const [clipped, setClipped] = useState<Clip>("none");
  const [condition, setCondition] = useState<Condition>("good");
  const [age, setAge] = useState<AgeGroup>("adult");
  const [shelter, setShelter] = useState(true);
  const [wet, setWet] = useState<boolean | null>(null);
  const t = (f: number) => formatTemp(f, tempUnit).replace(/\.0 /, " ");
  const w = weather ? { ...weather, wet: wet ?? weather.wet } : null;
  const a = w ? blanketAdvice({ tempF: w.tempF, windMph: w.windMph, wet: w.wet, highF: w.highF, clipped, condition, age, shelter }) : null;
  return (
    <section aria-label="Blanket advice" className="grid content-start gap-3 rounded-[16px] border border-line bg-card p-4 md:p-6">
      <h2 className="text-[19px]">Does my horse need a blanket?</h2>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Clipped?" htmlFor={`${id}-c`}>
          <Select id={`${id}-c`} value={clipped} onChange={(e) => setClipped(e.target.value as Clip)}>
            <option value="none">No, full coat</option><option value="partial">Partly (trace or bib clip)</option><option value="full">Fully clipped</option>
          </Select>
        </Field>
        <Field label="Body condition" htmlFor={`${id}-b`}>
          <Select id={`${id}-b`} value={condition} onChange={(e) => setCondition(e.target.value as Condition)}>
            <option value="thin">Thin</option><option value="good">Good</option><option value="heavy">Well covered or heavy</option>
          </Select>
        </Field>
        <Field label="Age" htmlFor={`${id}-a`}>
          <Select id={`${id}-a`} value={age} onChange={(e) => setAge(e.target.value as AgeGroup)}>
            <option value="young">Under 3 years</option><option value="adult">3 to 19</option><option value="senior">20 or older</option>
          </Select>
        </Field>
        <Field label="Shelter" htmlFor={`${id}-s`}>
          <Select id={`${id}-s`} value={shelter ? "yes" : "no"} onChange={(e) => setShelter(e.target.value === "yes")}>
            <option value="yes">Shed or windbreak</option><option value="no">None</option>
          </Select>
        </Field>
      </div>
      {!w || !a ? (
        <p className="text-muted">Save where your barn is, and the weather fills this in. You can also see how it works at any temperature once the weather loads.</p>
      ) : (
        <div className="grid gap-2 rounded-[12px] border border-line bg-side p-3" aria-live="polite">
          <p className="flex flex-wrap items-center gap-2 text-[19px] font-bold" data-testid="blanket-headline">
            <Icon name={a.level === "none" ? "sun" : "shield"} className="text-teal" />{a.headline}
            {a.waterproof && <Badge tone="teal">Waterproof</Badge>}
          </p>
          <p>{a.fill}.</p>
          <p className="text-[15px] text-muted">Plans for {t(w.tempF)}{a.feelsF !== Math.round(w.tempF) ? `, feels like ${t(a.feelsF)}` : ""}{w.wet ? ", wet" : ", dry"}. This horse is comfortable without one down to about {t(a.comfortF)}.</p>
          <label className="flex min-h-11 items-center gap-2 text-[15px]"><input type="checkbox" className="h-5 w-5" checked={w.wet} onChange={(e) => setWet(e.target.checked)} />Rain, snow or wet ground expected</label>
          <details>
            <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-teal">Why</summary>
            <ul className="list-disc pl-6 text-[15px]">{a.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          </details>
          <ul className="grid gap-1 text-[15px]">{a.cautions.map((c) => <li key={c} className="flex items-start gap-2"><Icon name="alert" size={18} className="mt-0.5 shrink-0 text-gold-ink" />{c}</li>)}</ul>
        </div>
      )}
      <p className="text-[14px] text-muted">
        Our own rule of thumb, not a rule: the horse in front of you always wins. Read more:{" "}
        {BLANKET_SOURCES.map((s, i) => <span key={s.href}>{i > 0 && ", "}<a href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a></span>)}.
      </p>
    </section>
  );
}
