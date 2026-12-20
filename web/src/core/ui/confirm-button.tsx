"use client";
import { useEffect, useState } from "react";

// A delete button that needs a second tap, so one slip of the thumb can't remove anything.
const BARE_5000 = 5000;
export function ConfirmButton({ label, confirmLabel, className = "btn btn-danger", name, value, role }:
  { label: string; confirmLabel: string; className?: string; name?: string; value?: string; role?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), BARE_5000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="submit"
      name={name}
      role={role}
      value={value}
      className={className}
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
