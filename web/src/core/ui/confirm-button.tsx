"use client";
import { useEffect, useState, type ComponentProps, type MouseEvent } from "react";
import { Button } from "@core/ui/button";

// Delete buttons that need a second tap, so one slip of the thumb can't remove anything.
const ARMED_MS = 5000;
const AGAIN = "Tap again to remove";

/** The first tap only arms the button; the next one within 5 seconds goes through. A mouse double-click counts as one tap. */
function useArmed() {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), ARMED_MS);
    return () => clearTimeout(t);
  }, [armed]);
  const tap = (e: MouseEvent<HTMLButtonElement>, go?: (e: MouseEvent<HTMLButtonElement>) => void) => {
    if (!armed || e.detail > 1) {
      e.preventDefault();
      setArmed(true);
      return;
    }
    setArmed(false);
    go?.(e);
  };
  return { armed, tap };
}

export function ConfirmButton({ label, confirmLabel, className = "btn btn-danger", name, value, role }:
  { label: string; confirmLabel: string; className?: string; name?: string; value?: string; role?: string }) {
  const { armed, tap } = useArmed();
  return (
    <button type="submit" name={name} role={role} value={value} className={className} aria-live="polite" onClick={(e) => tap(e)}>
      {armed ? confirmLabel : label}
    </button>
  );
}

/**
 * The normal Button with a second tap. `again` is what it says once armed; pass null where nothing is removed.
 * The spoken name keeps the first one ("Tap again to remove: Remove Main arena"), so the row stays clear.
 */
export function SureButton({ again = AGAIN, onClick, children, "aria-label": name, ...rest }:
  ComponentProps<typeof Button> & { again?: string | null }) {
  const { armed, tap } = useArmed();
  if (again === null) return <Button {...rest} onClick={onClick} aria-label={name}>{children}</Button>;
  if (!armed) return <Button {...rest} aria-live="polite" aria-label={name} onClick={(e) => tap(e)}>{children}</Button>;
  return (
    <Button {...rest} variant="danger" size={rest.size === "icon" ? "sm" : rest.size} aria-live="polite"
      aria-label={name && `${again}: ${name}`} onClick={(e) => tap(e, onClick)}>
      {again}{!name && <span className="sr-only">: {children}</span>}
    </Button>
  );
}
