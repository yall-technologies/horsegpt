"use client";
import type { ReactNode } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { cx } from "@core/ui/cx";

export const n = (s: string) => (s.trim() === "" ? NaN : Number(s.replace(/,/g, "")));

export function Answer({ children, empty, tone = "ok" }: { children?: ReactNode; empty: string; tone?: "ok" | "warn" | "bad" }) {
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

export function Num({ id, label, value, set, unit, hint, step = "any", min = "0" }: {
  id: string; label: string; value: string; set: (v: string) => void; unit?: string; hint?: string; step?: string; min?: string;
}) {
  return (
    <Field label={unit ? `${label} (${unit})` : label} htmlFor={id} hint={hint}>
      <TextInput id={id} inputMode="decimal" type="number" step={step} min={min} value={value} onChange={(e) => set(e.target.value)}
        aria-describedby={hint ? `${id}-hint` : undefined} />
    </Field>
  );
}
