"use client";
import { useId, useMemo, useState } from "react";
import { Select } from "@/components/care/fields";
import { Badge, Button, Icon } from "@/components/ui";
import { COLOR_PRESETS, DEFAULT_PARENT, foalOdds, LOCI, parentFromColor, type Parent } from "@/lib/genetics";
import { Bar } from "./dialog";

/** "E? A? Cr/n" style line, leaving out genes set to "none". */
function summary(p: Parent): string {
  return LOCI.filter((l) => l.id === "E" || l.id === "A" || p[l.id] !== "nn")
    .map((l) => `${l.short}: ${l.options.find((o) => o.value === p[l.id])?.label.replace(/ \(.*\)$/, "") ?? p[l.id]}`).join(" · ");
}

type HorseOpt = { id: string; name: string; color: string | null; sex: string | null };

function ParentPicker({ who, value, onChange, horses }: { who: "Sire" | "Dam"; value: Parent; onChange: (p: Parent) => void; horses: HorseOpt[] }) {
  const id = useId();
  const [from, setFrom] = useState("");
  const male = (s: string | null) => s === "stallion" || s === "colt" || s === "gelding";
  const list = [...horses].sort((a, b) => Number(who === "Sire" ? !male(a.sex) : male(a.sex)) - Number(who === "Sire" ? !male(b.sex) : male(b.sex)) || a.name.localeCompare(b.name));
  return (
    <fieldset className="grid content-start gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <legend className="px-1 text-[19px] font-bold">{who}</legend>
      {horses.length > 0 && (
        <div className="field">
          <label htmlFor={`${id}-h`}>From your horses</label>
          <Select id={`${id}-h`} value={from} onChange={(e) => {
            setFrom(e.target.value);
            const h = horses.find((x) => x.id === e.target.value);
            if (h) onChange(parentFromColor(h.color));
          }}>
            <option value="">Pick a horse (optional)</option>
            {list.map((h) => <option key={h.id} value={h.id}>{h.name}{h.color ? ` (${h.color})` : " (no color saved)"}</option>)}
          </Select>
        </div>
      )}
      <div className="field">
        <label htmlFor={`${id}-c`}>Start from a color</label>
        <Select id={`${id}-c`} value="" onChange={(e) => { if (e.target.value) { setFrom(""); onChange(parentFromColor(e.target.value)); } }}>
          <option value="">Pick a color</option>
          {COLOR_PRESETS.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
      </div>
      <p className="text-[15px]"><span className="text-muted">Genes used: </span><span className="num">{summary(value)}</span></p>
      <details className="group rounded-[12px] border border-line">
        <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-3 font-semibold">Change genes (from a color test)<Icon name="chevronDown" size={18} className="ml-auto group-open:rotate-180" /></summary>
        <div className="grid items-start gap-3 border-t border-line p-3 sm:grid-cols-2">
          {LOCI.map((l) => (
            <div key={l.id} className="field content-start">
              <label htmlFor={`${id}-${l.id}`}>{l.short}</label>
              <Select id={`${id}-${l.id}`} value={value[l.id]} aria-describedby={`${id}-${l.id}-hint`} onChange={(e) => onChange({ ...value, [l.id]: e.target.value } as Parent)}>
                {l.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
              <p id={`${id}-${l.id}-hint`} className="hint">{l.help}</p>
            </div>
          ))}
        </div>
      </details>
    </fieldset>
  );
}

export function GeneticsCalc({ horses }: { horses: HorseOpt[] }) {
  const [sire, setSire] = useState<Parent>(() => parentFromColor("Bay"));
  const [dam, setDam] = useState<Parent>(() => parentFromColor("Palomino"));
  const r = useMemo(() => foalOdds(sire, dam), [sire, dam]);
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? r.colors : r.colors.slice(0, 12);
  return (
    <div className="grid gap-5">
      <div className="grid gap-4 lg:grid-cols-2">
        <ParentPicker who="Sire" value={sire} onChange={setSire} horses={horses} />
        <ParentPicker who="Dam" value={dam} onChange={setDam} horses={horses} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon="retry" onClick={() => { setSire(dam); setDam(sire); }}>Swap sire and dam</Button>
        <Button size="sm" variant="ghost" onClick={() => { setSire({ ...DEFAULT_PARENT }); setDam({ ...DEFAULT_PARENT }); }}>Start over</Button>
      </div>
      <section aria-labelledby="h-foal" aria-live="polite" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
        <h2 id="h-foal">Foal colors</h2>
        {r.warnings.map((w) => (
          <p key={w} role={/lethal/.test(w) ? "alert" : undefined} className={/lethal/.test(w) ? "flex items-start gap-2 rounded-[12px] border border-[#E7B8B1] bg-error-soft p-3 font-semibold" : "flex items-start gap-2 rounded-[12px] border border-gold-line bg-gold-soft p-3"}>
            <Icon name="alert" className={/lethal/.test(w) ? "mt-0.5 shrink-0 text-error" : "mt-0.5 shrink-0"} />{w}
          </p>
        ))}
        <ol className="grid gap-2">
          {shown.map((c) => (
            <li key={c.name} className="grid gap-1.5 rounded-[12px] border border-line p-3">
              <div className="flex items-baseline gap-3">
                <span className="min-w-0 flex-1 font-semibold">{c.name}</span>
                <span className="num text-[18px] font-bold">{c.pct}%</span>
              </div>
              <Bar pct={c.pct} label={`${c.name}: ${c.pct}%`} tone={/Lethal/.test(c.name) ? "danger" : "teal"} />
              <details>
                <summary className="inline-flex min-h-11 cursor-pointer items-center text-[15px] text-teal">Genes ({c.genotypes.length})</summary>
                <ul className="mt-1 grid gap-1 text-[14.5px]">
                  {c.genotypes.slice(0, 12).map((g) => <li key={g.text} className="flex gap-3"><code className="num min-w-0 flex-1 break-words">{g.text}</code><span className="num">{g.pct}%</span></li>)}
                  {c.genotypes.length > 12 && <li className="text-muted">and {c.genotypes.length - 12} more</li>}
                </ul>
              </details>
            </li>
          ))}
        </ol>
        {r.colors.length > 12 && <Button size="sm" onClick={() => setShowAll(!showAll)} className="justify-self-start">{showAll ? "Show fewer" : `Show all ${r.colors.length} colors`}</Button>}
        {r.grayPct > 0 && <p><Badge tone="neutral">Gray</Badge> {r.grayPct}% of foals will turn gray with age.</p>}
        <p className="text-[14.5px] text-muted">Odds assume each gene is passed on separately. A color test from a lab gives the exact genes; then these odds are exact too.</p>
      </section>
    </div>
  );
}

