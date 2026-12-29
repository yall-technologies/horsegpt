import { useId, type ComponentProps, type ReactNode } from "react";
import { cx } from "@core/ui/cx";
import { US_STATES } from "@core/config/states";

type Base = { label: string; hint?: string; optional?: boolean; className?: string };
function Field({ id, label, hint, optional, className, children }: Base & { id: string; children: ReactNode }) {
  return (
    <div className={cx("field", className)}>
      <label htmlFor={id}>{label}{optional && <span className="font-normal text-muted"> (optional)</span>}</label>
      {children}
      {hint && <p id={`${id}-h`} className="text-[14.5px] text-muted">{hint}</p>}
    </div>
  );
}
const strip = ({ label, hint, optional, className, ...rest }: Base & Record<string, unknown>) => ({ base: { label, hint, optional, className }, rest });

export function TextField(props: Base & Omit<ComponentProps<"input">, "id">) {
  const id = useId(), { base, rest } = strip(props);
  return <Field id={id} {...base}><input id={id} className="input" autoComplete="off" aria-describedby={props.hint ? `${id}-h` : undefined} {...rest} /></Field>;
}
export function AreaField(props: Base & Omit<ComponentProps<"textarea">, "id">) {
  const id = useId(), { base, rest } = strip(props);
  return <Field id={id} {...base}><textarea id={id} className="input" rows={3} aria-describedby={props.hint ? `${id}-h` : undefined} {...rest} /></Field>;
}
export function PickField({ options = [], any, children, ...props }: Base & Omit<ComponentProps<"select">, "id"> & { options?: readonly (readonly [string, string])[]; any?: string }) {
  const id = useId(), { base, rest } = strip(props);
  return (
    <Field id={id} {...base}>
      <select id={id} className="input" aria-describedby={props.hint ? `${id}-h` : undefined} {...rest}>
        {any !== undefined && <option value="">{any}</option>}
        {options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}{children}
      </select>
    </Field>
  );
}
export const StateField = (props: Partial<Base> & { name?: string; defaultValue?: string | null; any?: string }) =>
  <PickField label={props.label ?? "State"} name={props.name ?? "state"} options={US_STATES} any={props.any ?? "Pick a state"} defaultValue={props.defaultValue ?? ""} optional={props.optional} />;

export function TickField({ label, hint, ...rest }: Omit<Base, "className" | "optional"> & Omit<ComponentProps<"input">, "id" | "type">) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="flex min-h-12 cursor-pointer items-center gap-3"><input id={id} type="checkbox" className="h-6 w-6 shrink-0 accent-teal" {...rest} /><span className="font-semibold">{label}</span></label>
      {hint && <p className="pl-9 text-[14.5px] text-muted">{hint}</p>}
    </div>
  );
}
const PILL = "inline-flex min-h-12 cursor-pointer items-center rounded-[14px] border-[1.5px] border-line bg-card px-4 font-semibold has-[:checked]:border-teal has-[:checked]:bg-teal has-[:checked]:text-white has-[:focus-visible]:outline-2";
/** Big tick-off pills: pick one (single) or as many as fit. */
export function Pills({ legend, name, options, picked, single, hint }: { legend: string; name: string; options: readonly (readonly [string, string])[]; picked: string[]; single?: boolean; hint?: string }) {
  if (!options.length) return null;
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 font-semibold">{legend}</legend>
      {hint && <p className="text-[14.5px] text-muted">{hint}</p>}
      <div className="flex flex-wrap gap-2">
        {options.map(([k, l]) => <label key={k} className={PILL}><input type={single ? "radio" : "checkbox"} name={name} value={k} defaultChecked={picked.includes(k)} className="sr-only" />{l}</label>)}
      </div>
    </fieldset>
  );
}
export function PhotoField({ name = "photos", label = "Photos", hint = "JPG, PNG or WebP, up to 5 MB each. Where a photo was taken is removed." }: { name?: string; label?: string; hint?: string }) {
  return <TextField label={label} hint={hint} optional name={name} type="file" accept="image/jpeg,image/png,image/webp" multiple />;
}
