"use client";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";

// A read-only box with a Copy button. Used for invite links and the calendar link.
export function CopyField({ label, value }: { label: string; value: string }) {
  const id = useId();
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setDone(true); } catch { setDone(false); document.getElementById(id)?.focus(); (document.getElementById(id) as HTMLInputElement | null)?.select(); }
  };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id={id} readOnly value={value} onFocus={(e) => e.currentTarget.select()} className="input min-h-14 min-w-0 flex-1 font-mono text-[14px] md:min-h-12" />
        <Button size="sm" icon={done ? "check" : "copy"} onClick={copy}>{done ? "Copied" : "Copy"}</Button>
      </div>
      <p role="status" className="sr-only">{done ? "Copied to the clipboard." : ""}</p>
    </div>
  );
}
