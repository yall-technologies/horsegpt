"use client";
import type { ReactNode } from "react";
import { NumberField } from "@/components/care/number-field";
import { rangeIn, type NumberRange } from "@/lib/read-number";
import { lbToKg, type Units } from "@/lib/units-system";
import { cx } from "@core/ui/cx";

/** A weight range (kept in pounds) in the member's unit. */
export const weightRange = (r: NumberRange, units: Units) => (units === "metric" ? rangeIn(r, lbToKg) : r);

export function Answer({ children, empty, tone = "ok" }: { children?: ReactNode; empty: ReactNode; tone?: "ok" | "warn" | "bad" }) {
  return (
    <div role="status" aria-live="polite" data-testid="calc-answer"
      className={cx("rounded-[14px] border p-4",
        !children ? "border-line bg-side text-muted" : tone === "bad" ? "border-[#E7B8B1] bg-error-soft" : tone === "warn" ? "border-gold-line bg-gold-soft" : "border-[#B9D8BF] bg-ok-soft")}>
      {children ?? empty}
    </div>
  );
}
export const Big = ({ children }: { children: ReactNode }) => <p className="num text-[26px] font-bold leading-tight md:text-[30px]">{children}</p>;
export const Source = ({ children }: { children: ReactNode }) => <p className="text-[14px] text-muted">Where this comes from: {children}</p>;
export const Grid = ({ children }: { children: ReactNode }) => <div className="grid gap-4 sm:grid-cols-2">{children}</div>;

export function Num({ id, label, value, set, range, unit, hint }: {
  id: string; label: string; value: string; set: (v: string) => void; range: NumberRange; unit?: string; hint?: string;
}) {
  return <NumberField id={id} label={unit ? `${label} (${unit})` : label} value={value} set={set} range={range} hint={hint} />;
}
