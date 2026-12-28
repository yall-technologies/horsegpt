"use client";
import { useId, useState } from "react";
import { Field, Select } from "@/components/care/fields";
import { Icon } from "@core/ui";
import type { Association } from "../../config/tools-defaults";
import type { Layout } from "../../domain/arena";
import { ASSOCIATIONS, checkBarrels } from "../../domain/arena-checks";
import { useToolsRules } from "../tools-rules";

/** Checks the pattern against the minimum distances of the association the member picks. */
export function BarrelCheck({ layout }: { layout: Layout }) {
  const id = useId();
  const rules = useToolsRules();
  const [which, setWhich] = useState<Association>("wpra");
  const warnings = checkBarrels(layout, rules.barrels[which]);
  const hasBarrels = layout.elements.some((e) => e.type === "barrel");
  return (
    <section aria-label="Barrel distance check" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <Field label="Check distances for" htmlFor={id}>
        <Select id={id} value={which} onChange={(e) => setWhich(e.target.value as Association)}>
          {ASSOCIATIONS.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
        </Select>
      </Field>
      <div role="status" aria-live="polite">
        {warnings.length > 0 ? (
          <ul className="grid gap-1 rounded-[12px] border border-gold-line bg-gold-soft p-3 text-[15px]">
            {warnings.map((w) => <li key={w} className="flex items-start gap-2"><Icon name="alert" size={18} className="mt-0.5 shrink-0" />{w}</li>)}
          </ul>
        ) : hasBarrels && <p className="flex items-start gap-2 text-[15px]"><Icon name="check" size={18} className="mt-0.5 shrink-0" />Meets the minimum distances we check.</p>}
      </div>
      <p className="text-[14px] text-muted">Check the current rulebook before a show.</p>
    </section>
  );
}
