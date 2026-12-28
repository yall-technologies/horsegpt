"use client";
import type { ReactNode } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { cx } from "@core/ui/cx";

// The pieces every calculator is built from. Fixed words and worked-out values sit in separate text, so Spanish can swap the words.
export const n = (s: string) => (s.trim() === "" ? NaN : Number(s.replace(/,/g, "")));

export type Tone = "ok" | "warn" | "bad";
export function Answer({ children, empty, tone = "ok", testId = "calc-answer" }: { children?: ReactNode; empty: string; tone?: Tone; testId?: string }) {
  return (
    <div role="status" aria-live="polite" data-testid={testId}
      className={cx("rounded-[14px] border p-4",
        !children ? "border-line bg-side text-muted" : tone === "bad" ? "border-[#E7B8B1] bg-error-soft" : tone === "warn" ? "border-gold-line bg-gold-soft" : "border-[#B9D8BF] bg-ok-soft")}>
      {children || empty}
    </div>
  );
}
export const Big = ({ children }: { children: ReactNode }) => <p className="num text-[26px] font-bold leading-tight md:text-[30px]">{children}</p>;
export const Line = ({ label, children }: { label: string; children: ReactNode }) => <p><span>{label}</span> <span className="num font-semibold">{children}</span></p>;
export const Source = ({ children }: { children: ReactNode }) => <p className="text-[14px] text-muted"><span>Where this comes from:</span> <span>{children}</span></p>;
export const Grid = ({ children }: { children: ReactNode }) => <div className="grid items-start gap-4 sm:grid-cols-2">{children}</div>;

/** A few plain buttons where one is picked. */
export function Choices<K extends string>({ legend, options, value, set }: { legend: string; options: readonly (readonly [K, string])[]; value: K; set: (k: K) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={value === k} onClick={() => set(k)}
            className={cx("min-h-12 rounded-[12px] border-[1.5px] px-4 font-semibold", value === k ? "border-teal bg-teal text-white" : "border-line bg-card hover:bg-soft")}>{label}</button>
        ))}
      </div>
    </fieldset>
  );
}

export function Num({ id, label, value, set, unit, hint }: { id: string; label: string; value: string; set: (v: string) => void; unit?: string; hint?: string }) {
  return (
    <Field label={unit ? `${label} (${unit})` : label} htmlFor={id} hint={hint}>
      <TextInput id={id} inputMode="decimal" type="number" step="any" min="0" value={value} onChange={(e) => set(e.target.value)}
        aria-describedby={hint ? `${id}-hint` : undefined} />
    </Field>
  );
}
