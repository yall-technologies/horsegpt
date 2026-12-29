import { useId, type ComponentProps, type ReactNode } from "react";
import { cx } from "@core/ui/cx";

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
