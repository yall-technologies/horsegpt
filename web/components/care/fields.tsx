import type { ComponentProps, ReactNode } from "react";
import { cx } from "@core/ui/cx";
import type { Said } from "@/lib/coggins-saved";
import { SaidLines } from "./said-lines";

// Form pieces for the care forms: label above, hint under, 56px tall on phones.
const control = "input min-h-14 md:min-h-12 text-[16.5px] md:text-base";

export function Field({ label, hint, htmlFor, children, className }: { label: string; hint?: ReactNode; htmlFor: string; children: ReactNode; className?: string }) {
  return (
    <div className={cx("field", className)}>
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && <p className="hint" id={`${htmlFor}-hint`}>{hint}</p>}
    </div>
  );
}

export function TextInput({ className, ...rest }: ComponentProps<"input">) {
  return <input className={cx(control, className)} {...rest} />;
}

export function Select({ className, children, ...rest }: ComponentProps<"select">) {
  return <select className={cx(control, "appearance-auto pr-3", className)} {...rest}>{children}</select>;
}

export function TextArea({ className, ...rest }: ComponentProps<"textarea">) {
  return <textarea className={cx("input min-h-24 py-3 text-[16.5px] md:text-base", className)} {...rest} />;
}

/** Saved / not saved line under a form. Words and an icon, not color alone. A save that carries a warning is never green. */
export function FormNote({ result }: { result: ({ ok: boolean } & Said) | null }) {
  return (
    <p role="status" aria-live="polite" className={cx(!result && "sr-only",
      result && (result.ok && !result.warn ? "rounded-[12px] border border-ok-line bg-ok-soft px-3 py-2" : "rounded-[12px] border border-error-line bg-error-soft px-3 py-2"))}>
      {result?.warn ? <SaidLines said={result} /> : result ? <><span className="font-semibold">{result.ok ? "Saved. " : "Not saved. "}</span>{result.message.replace(/^Saved[.:] /, "")}</> : ""}
    </p>
  );
}
