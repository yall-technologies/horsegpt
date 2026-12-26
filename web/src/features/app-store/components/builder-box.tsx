import type { ReactNode } from "react";

/** A labelled box in the builder. The words under it say what to fix; the box is marked for screen readers too. */
export function BuilderBox({ id, label, bad, children }: { id: string; label: string; bad?: string; children: ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {bad && <p id={`${id}-bad`} className="font-semibold text-error">{bad}</p>}
    </div>
  );
}

/** What goes on the input itself. */
export const boxProps = (id: string, bad?: string) => ({ id, className: "input", "aria-invalid": bad ? true : undefined, "aria-describedby": bad ? `${id}-bad` : undefined });
