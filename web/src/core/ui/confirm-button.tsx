"use client";
import { useEffect, useState, type ReactNode } from "react";

// A delete button that needs a second tap, so one slip of the thumb can't remove anything.
// Until the first tap it is a plain button: a tap made before the page's scripts have loaded must never send the form.
const BARE_5000 = 5000;
export function ConfirmButton({ label, confirmLabel, className = "btn btn-danger", name, value, role, aria, disabled }:
  { label: ReactNode; confirmLabel: string; className?: string; name?: string; value?: string; role?: string; aria?: string; disabled?: boolean }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), BARE_5000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      type={armed ? "submit" : "button"}
      name={name}
      role={role}
      value={value}
      className={className}
      disabled={disabled}
      aria-label={aria && (armed ? `${confirmLabel}: ${aria}` : aria)}
      aria-live="polite"
      onClick={(e) => {
        if (!armed) {
          e.preventDefault();
          setArmed(true);
        }
      }}
    >
      {armed ? confirmLabel : label}
    </button>
  );
}
