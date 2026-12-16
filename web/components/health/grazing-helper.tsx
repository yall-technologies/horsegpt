"use client";
import { useId, useMemo, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Badge } from "@/components/ui/badge";
import { GRAZING_TIPS, grazingRisk, type GrazeInput } from "@/lib/laminitis";

const TONE = { lower: "ok", caution: "warn", high: "danger" } as const;
const WORD = { lower: "Lower risk right now", caution: "Be careful", high: "High sugar risk: skip grass or keep it short" } as const;

// Is it a risky time for a laminitis-prone horse to graze? Rules from extension pages (see the sources below).
export function GrazingHelper({ month }: { month: number }) {
  const id = useId();
  const [v, setV] = useState({ low: "", sunny: true, freeze: false, drought: false, fresh: false, hour: "7" });
  const input: GrazeInput = { month, lowF: v.low.trim() === "" || Number.isNaN(Number(v.low)) ? null : Number(v.low), sunny: v.sunny, hardFreeze: v.freeze, drought: v.drought, newGrowth: v.fresh, hour: Number(v.hour) };
  const r = useMemo(() => grazingRisk(input), [input.month, input.lowF, input.sunny, input.hardFreeze, input.drought, input.newGrowth, input.hour]); // eslint-disable-line react-hooks/exhaustive-deps
  const chk = (k: "sunny" | "freeze" | "drought" | "fresh", label: string) => (
    <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-3 py-3 hover:bg-soft has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
      <input type="checkbox" checked={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.checked })} className="h-6 w-6 shrink-0 accent-[#0B6E66]" /><span>{label}</span>
    </label>
  );
  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <div className="grid gap-3">
        <Field label="Last night's low (°F)" htmlFor={`${id}-low`} hint="Under 40 °F, or 40 to 45 °F, leaves sugar in the grass"><TextInput id={`${id}-low`} inputMode="numeric" value={v.low} onChange={(e) => setV({ ...v, low: e.target.value })} autoComplete="off" aria-describedby={`${id}-low-hint`} /></Field>
        <Field label="When will the horse graze?" htmlFor={`${id}-hr`}>
          <Select id={`${id}-hr`} value={v.hour} onChange={(e) => setV({ ...v, hour: e.target.value })}>
            <option value="1">Night (before 3 a.m.)</option><option value="7">Early morning (3 a.m. to 10 a.m.)</option><option value="12">Late morning to early afternoon</option><option value="16">Late afternoon and evening</option><option value="22">Night (after 8 p.m.)</option>
          </Select>
        </Field>
        {chk("sunny", "Bright sun today")}{chk("freeze", "A hard freeze in the last day or two")}{chk("drought", "Dry, stressed grass (drought)")}{chk("fresh", "Young, fast-growing grass")}
      </div>
      <div role="status" aria-live="polite" className={`grid gap-2 rounded-[16px] border p-4 ${r.level === "high" ? "border-[#E7B8B1] bg-error-soft" : r.level === "caution" ? "border-gold-line bg-gold-soft" : "border-[#B9D8BF] bg-ok-soft"}`}>
        <div className="flex flex-wrap items-center gap-2"><h3 className="min-w-0 flex-1 text-[19px]">{WORD[r.level]}</h3><Badge tone={TONE[r.level]}>{r.level === "lower" ? "Lower" : r.level === "caution" ? "Caution" : "High"}</Badge></div>
        <ul className="grid list-disc gap-1 pl-5">{r.reasons.map((x) => <li key={x}>{x}</li>)}</ul>
        <p className="font-semibold">{r.bestWindow}</p>
        <p className="text-[14.5px] text-muted">A guide for a horse that is prone to laminitis. It is not a test of the grass. Ask your vet about your horse.</p>
      </div>
      <ul className="grid list-disc gap-1 pl-5 lg:col-span-2">{GRAZING_TIPS.map((t) => <li key={t}>{t}</li>)}</ul>
    </div>
  );
}
