"use client";
import { useEffect, useState } from "react";

// A delete button that needs a second tap, so one slip of the thumb can't remove anything.
export function ConfirmButton({ label, confirmLabel, className = "btn btn-danger" }: { label: string; confirmLabel: string; className?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 5000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="submit"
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
