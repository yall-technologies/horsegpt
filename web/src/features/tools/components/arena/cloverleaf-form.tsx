"use client";
import { useId, useState } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { Button, Icon } from "@core/ui";
import { clampEl, dist, fromFt, round1, type ArenaEl, type Layout } from "../../domain/arena";
import { CLOVERLEAF_FT, cloverleaf } from "../../domain/arena-templates";
import type { Change } from "./use-layout-history";

const BOX = { min: 1, max: 1000, step: 0.1 };
const FIELDS = [
  { key: "startToFirst", label: "Start line to barrels 1 and 2" }, { key: "firstToSecond", label: "Barrel 1 to barrel 2" },
  { key: "toThird", label: "Barrels 1 and 2 to barrel 3" }, { key: "startFromFence", label: "Start line from the end fence" },
] as const;

/** Barrel pattern distances: change any and put the barrels back in a cloverleaf with them. */
export function CloverleafForm({ layout: l, change }: { layout: Layout; change: Change }) {
  const id = useId();
  const u = l.unit;
  const standard = (ft: number) => round1(fromFt(ft, u));
  const start = l.elements.find((e) => e.type === "start");
  const [first, second, third] = l.elements.filter((e) => e.type === "barrel");
  const apart = (a?: ArenaEl, b?: ArenaEl) => (a && b ? round1(dist(a, b)) : null);
  const [v, setV] = useState({
    startToFirst: start && first ? round1(Math.abs(start.y - first.y)) : standard(CLOVERLEAF_FT.startToFirst),
    firstToSecond: apart(first, second) ?? standard(CLOVERLEAF_FT.firstToSecond),
    toThird: apart(first, third) ?? standard(CLOVERLEAF_FT.toThird),
    startFromFence: start ? round1(l.length - start.y) : standard(CLOVERLEAF_FT.startFromFence),
  });
  const usual = [CLOVERLEAF_FT.startToFirst, CLOVERLEAF_FT.firstToSecond, CLOVERLEAF_FT.toThird].map(standard).join(", ");
  return (
    <details className="group rounded-[16px] border border-line bg-card">
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 font-semibold">Cloverleaf distances<Icon name="chevronDown" size={18} className="ml-auto group-open:rotate-180" /></summary>
      <form className="grid gap-3 border-t border-line p-4" onSubmit={(e) => {
        e.preventDefault();
        change((x) => {
          const fresh = cloverleaf({ unit: x.unit, width: x.width, length: x.length, ...v }).elements.map((el) => clampEl(el, x));
          return { ...x, elements: [...fresh, ...x.elements.filter((el) => el.type !== "barrel" && el.type !== "start")] };
        });
      }}>
        <div className="grid grid-cols-2 gap-2">
          {FIELDS.map((f) => (
            <Field key={f.key} label={`${f.label} (${u})`} htmlFor={`${id}-${f.key}`}>
              <TextInput id={`${id}-${f.key}`} type="number" inputMode="decimal" {...BOX} required value={v[f.key] || ""} onChange={(e) => setV({ ...v, [f.key]: Number(e.target.value) })} />
            </Field>
          ))}
        </div>
        <p className="text-[14px] text-muted"><span>Standard pattern, line to first barrel, first to second, and to third:</span> <span>{`${usual} ${u}.`}</span> <span>Use smaller numbers for a small arena.</span></p>
        <Button type="submit" size="sm" className="justify-self-start">Put the barrels at these distances</Button>
      </form>
    </details>
  );
}
