"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, type ButtonVariant } from "@core/ui/button";
import { Note } from "@/components/riding/dialog";
import type { Result } from "../domain/form";

/** One button for one change. sure asks for a second tap first, with those words. */
export function ActButton({ action, fields, label, about, sure, variant = "secondary", next }: {
  action: (f: FormData) => Promise<Result>; fields: Record<string, string>; label: string; about: string; sure?: string; variant?: ButtonVariant; next?: string;
}) {
  const router = useRouter();
  const [armed, setArmed] = useState(false);
  const [result, setResult] = useState<Result>(null);
  const [pending, start] = useTransition();
  const press = () => {
    if (sure && !armed) { setArmed(true); return; }
    setArmed(false);
    start(async () => {
      const f = new FormData();
      for (const [k, v] of Object.entries(fields)) f.set(k, v);
      try {
        const r = await action(f);
        setResult(r);
        if (r?.ok) { if (next) router.push(next); else router.refresh(); }
      } catch { setResult({ ok: false, message: "No signal. Nothing was changed." }); }
    });
  };
  const words = armed && sure ? sure : label;
  return (
    <span className="inline-grid gap-1">
      <Button size="sm" variant={armed ? "danger" : variant} disabled={pending} onClick={press} aria-label={`${words}: ${about}`}>{pending ? "Saving..." : words}</Button>
      <Note r={result} />
    </span>
  );
}
