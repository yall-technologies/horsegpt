"use client";
import { useOptimistic, useState, useTransition } from "react";
import { toggleSaveAction } from "@/app/(app)/market/actions";
import { cx } from "@/components/ui";

// Heart: flips at once, then saves. If saving fails it flips back and says why.
export function SaveButton({ id, saved, title, floating, withLabel }: { id: string; saved: boolean; title: string; floating?: boolean; withLabel?: boolean }) {
  const [real, setReal] = useState(saved);
  const [shown, setShown] = useOptimistic(real);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const click = () => {
    const next = !shown;
    setError(null);
    start(async () => {
      setShown(next);
      const r = await toggleSaveAction(id, next);
      if (r.ok) setReal(r.saved);
      else setError(r.error ?? "That didn't save. Try again.");
    });
  };
  return (
    <span className="relative inline-flex">
      <button type="button" onClick={click} aria-pressed={shown} aria-label={withLabel ? undefined : `${shown ? "Saved" : "Save"}: ${title}`}
        className={cx("inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-full border-[1.5px] font-semibold transition-colors",
          floating ? "border-transparent bg-card/95 shadow-sm hover:bg-card" : "border-line bg-card px-4 hover:bg-soft",
          shown ? "text-error" : "text-ink")}>
        <svg width={22} height={22} viewBox="0 0 24 24" aria-hidden="true" fill={shown ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round">
          <path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.5 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" />
        </svg>
        {withLabel && <span className="text-ink">{shown ? "Saved" : "Save"}</span>}
      </button>
      <span role="status" aria-live="polite" className={cx(error ? "absolute right-0 top-full z-20 mt-1 w-56 rounded-[10px] border border-[#E7B8B1] bg-error-soft px-2 py-1 text-[14px] text-ink" : "sr-only")}>
        {error ?? ""}
      </span>
    </span>
  );
}
