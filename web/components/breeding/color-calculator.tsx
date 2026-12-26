"use client";
import { useId, useMemo, useState } from "react";
import {
  ALLELES, BASE_COLORS, GENE_NAMES, LOCI, PATTERNS, chanceText, foalColors, genotypeText, guessColor,
  type BaseColor, type Copies, type Locus, type Parent, type PatternLocus,
} from "@/lib/breeding/color";
import { Field, Select } from "@/components/care/fields";

import { need } from "@core/data/need";
import { HorseOptions } from "@/components/horses/horse-options";
export type ColorHorse = { id: string; label: string; color: string | null; sex: string | null };

const TESTABLE: Locus[] = ["E", "A", "Cr", "D", "G", "Rn", "To", "O", "SW1", "LP", "Ch", "Z", "prl"];

function ParentBox({ title, value, onChange, horses }: { title: string; value: Parent; onChange: (p: Parent) => void; horses: ColorHorse[] }) {
  const id = useId();
  const [horse, setHorse] = useState("");
  const tested = Object.keys(value.tests).length;
  return (
    <fieldset className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <legend className="sr-only">{title}</legend>
      <p className="text-[19px] font-bold" aria-hidden="true">{title}</p>
      {horses.length > 0 && (
        <Field label="Start from one of my horses" htmlFor={`${id}-h`}>
          <Select id={`${id}-h`} value={horse} onChange={(e) => {
            setHorse(e.target.value);
            const h = horses.find((x) => x.id === e.target.value);
            if (h) { const g = guessColor(h.color); onChange({ color: g.color, patterns: g.patterns, tests: {} }); }
          }}>
            <option value="">Pick a horse (optional)</option>
            <HorseOptions horses={horses.map((h) => ({ id: h.id, name: `${h.label}${h.color ? ` (${h.color.toLowerCase()})` : ""}` }))} />
          </Select>
        </Field>
      )}
      <Field label="Color" htmlFor={`${id}-c`}>
        <Select id={`${id}-c`} value={value.color} onChange={(e) => onChange({ ...value, color: e.target.value as BaseColor })}>
          {BASE_COLORS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </Select>
      </Field>
      <div className="grid gap-2" role="group" aria-label={`${title}: patterns`}>
        <p className="text-[15px] font-semibold">Gray, roan and white patterns</p>
        <div className="grid grid-cols-2 gap-2">
          {PATTERNS.map(([k, label]) => (
            <label key={k} className="flex min-h-12 items-center gap-2.5 rounded-[12px] border border-line px-3 has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
              <input type="checkbox" checked={Boolean(value.patterns[k])} className="h-5 w-5 accent-[var(--color-teal)]"
                onChange={(e) => onChange({ ...value, patterns: { ...value.patterns, [k]: e.target.checked } as Partial<Record<PatternLocus, boolean>> })} />
              {label}
            </label>
          ))}
        </div>
      </div>
      <details className="rounded-[12px] border border-line">
        <summary className="flex min-h-12 cursor-pointer items-center px-3 font-semibold">Gene test results{tested ? ` (${tested})` : " (optional)"}</summary>
        <div className="grid gap-3 border-t border-line p-3 sm:grid-cols-2">
          {TESTABLE.map((l) => (
            <Field key={l} label={GENE_NAMES[l]} htmlFor={`${id}-t-${l}`}>
              <Select id={`${id}-t-${l}`} value={value.tests[l] ?? ""} onChange={(e) => {
                const tests = { ...value.tests };
                if (e.target.value === "") delete tests[l]; else tests[l] = Number(e.target.value) as Copies;
                onChange({ ...value, tests });
              }}>
                <option value="">Not tested</option>
                {(l === "O" ? [1, 0] as Copies[] : [2, 1, 0] as Copies[]).map((c) => <option key={c} value={c}>{genotypeText(l, c)}</option>)}
              </Select>
            </Field>
          ))}
        </div>
      </details>
    </fieldset>
  );
}

const parentFrom = (color: string | undefined, pats: string | undefined): Parent => ({
  color: (BASE_COLORS.some(([k]) => k === color) ? color : "chestnut") as BaseColor,
  patterns: Object.fromEntries((pats ?? "").split(",").filter((p) => PATTERNS.some(([k]) => k === p)).map((p) => [p, true])),
  tests: {},
});

/** Foal color and genetics: each parent's color, patterns and tests in; every foal color with its chance out. */
export function ColorCalculator({ horses, initial }: { horses: ColorHorse[]; initial: { sire?: string; dam?: string; sp?: string; dp?: string } }) {
  const [sire, setSire] = useState<Parent>(() => parentFrom(initial.sire ?? "bay", initial.sp));
  const [dam, setDam] = useState<Parent>(() => parentFrom(initial.dam ?? "chestnut", initial.dp));
  const r = useMemo(() => foalColors(sire, dam), [sire, dam]);
  const assumed = r.perGene.filter((g) => (g.sire.source === "assumed" || g.dam.source === "assumed") && (g.locus === "E" || g.locus === "A") && (g.foal[1] + g.foal[2]) > 0 && g.foal[0] > 0);
  const top = r.outcomes.filter((o) => !o.lethal);
  return (
    <div className="grid gap-6">
      <div className="grid gap-3 md:grid-cols-2">
        <ParentBox title="Sire" value={sire} onChange={setSire} horses={horses.filter((h) => h.sex !== "mare" && h.sex !== "filly")} />
        <ParentBox title="Dam" value={dam} onChange={setDam} horses={horses.filter((h) => h.sex !== "stallion" && h.sex !== "gelding" && h.sex !== "colt")} />
      </div>

      <section aria-labelledby="res-h" className="grid gap-3" aria-live="polite">
        <h2 id="res-h">The foal could be</h2>
        {r.warnings.map((w) => (
          <p key={w} role="alert" className="rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2"><span className="font-semibold">Warning. </span>{w}</p>
        ))}
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
          {r.outcomes.map((o) => (
            <li key={o.name} className="grid gap-1.5 px-4 py-3 md:grid-cols-[1fr_220px] md:items-center md:gap-4 md:px-5">
              <div className="min-w-0">
                <p className={`font-semibold long-text ${o.lethal ? "text-error" : ""}`}>{o.name.replace(/^./, (c) => c.toUpperCase())}</p>
                <p className="text-[14px] text-muted long-text">{o.genotypes.slice(0, 2).map((g) => g.text).join(" or ")}{o.genotypes.length > 2 ? " and others" : ""}</p>
              </div>
              <div className="flex items-center gap-3">
                <div aria-hidden="true" className="h-2.5 flex-1 overflow-hidden rounded-full bg-soft"><div className={`h-full rounded-full ${o.lethal ? "bg-error" : "bg-teal"}`} style={{ width: `${Math.max(2, o.chance * 100)}%` }} /></div>
                <span className="w-14 text-right font-bold num">{chanceText(o.chance)}</span>
              </div>
            </li>
          ))}
        </ul>
        {top.length === 1 && <p className="text-[15px]">Every foal from this cross is {need(top[0], "top[0]").name}.</p>}
        <p className="text-[15px] text-muted">
          Genes without a test are filled in from the color: when a color can hide one or two copies, each possible pair counts as equally likely.
          Rare hidden genes (pearl, and silver on a chestnut) count as absent unless you add a test.
          {assumed.length ? ` Here that matters for ${assumed.map((g) => ((GENE_NAMES[g.locus] ?? "").split(" (")[0] ?? "").toLowerCase()).join(" and ")}: a test would sharpen the odds.` : ""}
        </p>
      </section>

      <details className="rounded-[16px] border border-line bg-card">
        <summary className="flex min-h-14 cursor-pointer items-center px-4 font-semibold md:px-5">Gene by gene</summary>
        <div className="overflow-x-auto border-t border-line">
          <table className="w-full min-w-[560px] text-left text-[15px]">
            <thead><tr className="text-muted"><th className="px-4 py-2 font-semibold">Gene</th><th className="px-4 py-2 font-semibold">Sire</th><th className="px-4 py-2 font-semibold">Dam</th><th className="px-4 py-2 font-semibold">Foal</th></tr></thead>
            <tbody>
              {r.perGene.filter((g) => g.foal[0] < 1 || g.sire.source === "test" || g.dam.source === "test" || g.locus === "E" || g.locus === "A").map((g) => (
                <tr key={g.locus} className="border-t border-line">
                  <td className="px-4 py-2 font-semibold">{GENE_NAMES[g.locus]}</td>
                  <td className="px-4 py-2">{g.sire.options.map((c) => genotypeText(g.locus, c)).join(" or ")}{g.sire.source === "test" ? " (tested)" : ""}</td>
                  <td className="px-4 py-2">{g.dam.options.map((c) => genotypeText(g.locus, c)).join(" or ")}{g.dam.source === "test" ? " (tested)" : ""}</td>
                  <td className="px-4 py-2 num">{([2, 1, 0] as Copies[]).filter((c) => g.foal[c] > 0.0005).map((c) => `${genotypeText(g.locus, c)} ${chanceText(g.foal[c])}`).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-4 py-3 text-[14px] text-muted md:px-5">Alleles: {LOCI.map((l) => `${ALLELES[l][0]}/${ALLELES[l][1]}`).join(", ")}. A color DNA test from a lab settles any gene for good.</p>
      </details>
    </div>
  );
}
