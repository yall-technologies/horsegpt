import type { ReactNode } from "react";
import type { Choice } from "./choices";

type Base = { name: string; label: string; hint?: string; value?: string | number | null; required?: boolean };
const hintId = (name: string) => `${name}-hint`;
const Box = ({ name, label, hint, required, children }: Base & { children: ReactNode }) => (
  <div className="field grid content-start gap-1"><label htmlFor={name}>{label}{!required && <span className="font-normal text-muted"> (optional)</span>}</label>{hint && <p id={hintId(name)} className="text-[14.5px] text-muted">{hint}</p>}{children}</div>
);
const wired = ({ name, hint, value, required }: Base) => ({ id: name, name, defaultValue: value ?? "", required, "aria-describedby": hint ? hintId(name) : undefined });

type Typed = Base & { type?: "text" | "date" | "time" | "datetime-local" | "email" | "tel" | "url"; max?: number; numbers?: boolean; money?: boolean; placeholder?: string };
export const TextField = ({ type = "text", max, numbers, money, placeholder, ...b }: Typed) => (
  <Box {...b}><input {...wired(b)} type={type} maxLength={max} inputMode={money ? "decimal" : numbers ? "numeric" : undefined} placeholder={placeholder} className="input min-h-12" /></Box>
);
export const LongField = ({ rows = 3, max, ...b }: Base & { rows?: number; max?: number }) => <Box {...b}><textarea {...wired(b)} rows={rows} maxLength={max} className="input" /></Box>;
export const PickField = ({ choices, none, ...b }: Base & { choices: readonly Choice[]; none?: string }) => (
  <Box {...b}><select {...wired(b)} className="input min-h-12">{none && <option value="">{none}</option>}{choices.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></Box>
);
export const TickField = ({ name, label, hint, on, value = "1" }: { name: string; label: ReactNode; hint?: string; on?: boolean; value?: string }) => (
  <label className="flex min-h-12 cursor-pointer items-start gap-3 py-2"><input type="checkbox" name={name} value={value} defaultChecked={on} className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--color-teal)]" /><span>{label}{hint && <span className="block text-[14.5px] text-muted">{hint}</span>}</span></label>
);
