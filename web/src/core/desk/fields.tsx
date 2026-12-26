import { useId, type ReactNode } from "react";
import type { Choice } from "./choices";

type Base = { name: string; label: string; hint?: string; value?: string | number | null; required?: boolean };
/** Each box gets its own id, so the same form can stand on a screen more than once. */
const useBox = ({ name, hint, value, required }: Base) => {
  const id = useId();
  return { id, name, defaultValue: value ?? "", required, "aria-describedby": hint ? `${id}-hint` : undefined };
};
const Box = ({ id, label, hint, required, children }: Base & { id: string; children: ReactNode }) => (
  <div className="field grid content-start gap-1"><label htmlFor={id}>{label}{!required && <span className="font-normal text-muted"> (optional)</span>}</label>{hint && <p id={`${id}-hint`} className="text-[14.5px] text-muted">{hint}</p>}{children}</div>
);

type Typed = Base & { type?: "text" | "date" | "time" | "datetime-local" | "email" | "tel" | "url"; max?: number; numbers?: boolean; money?: boolean; placeholder?: string };
export function TextField({ type = "text", max, numbers, money, placeholder, ...b }: Typed) {
  const box = useBox(b);
  return <Box {...b} id={box.id}><input {...box} type={type} maxLength={max} inputMode={money ? "decimal" : numbers ? "numeric" : undefined} placeholder={placeholder} className="input min-h-12" /></Box>;
}
export function LongField({ rows = 3, max, ...b }: Base & { rows?: number; max?: number }) {
  const box = useBox(b);
  return <Box {...b} id={box.id}><textarea {...box} rows={rows} maxLength={max} className="input" /></Box>;
}
export function PickField({ choices, none, ...b }: Base & { choices: readonly Choice[]; none?: string }) {
  const box = useBox(b);
  return <Box {...b} id={box.id}><select {...box} className="input min-h-12">{none && <option value="">{none}</option>}{choices.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></Box>;
}
export const TickField = ({ name, label, hint, on, value = "1" }: { name: string; label: ReactNode; hint?: string; on?: boolean; value?: string }) => (
  <label className="flex min-h-12 cursor-pointer items-start gap-3 py-2"><input type="checkbox" name={name} value={value} defaultChecked={on} className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--color-teal)]" /><span>{label}{hint && <span className="block text-[14.5px] text-muted">{hint}</span>}</span></label>
);
