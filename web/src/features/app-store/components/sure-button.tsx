"use client";
import { useEffect, useState } from "react";
import { Button, type ButtonVariant } from "@core/ui/button";

const ARMED_MS = 6000;

/** A button that needs a second tap, for things that can't be taken back. */
export function SureButton({ label, sure, onSure, busy, variant = "danger" }: { label: string; sure: string; onSure: () => void; busy?: boolean; variant?: ButtonVariant }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), ARMED_MS);
    return () => clearTimeout(t);
  }, [armed]);
  const tap = () => { if (armed) onSure(); setArmed(!armed); };
  return <Button variant={variant} size="sm" className="max-w-full whitespace-normal" disabled={busy} aria-live="polite" onClick={tap}>{armed ? sure : label}</Button>;
}
