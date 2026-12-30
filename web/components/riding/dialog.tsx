"use client";
import type { Said } from "@/lib/coggins-saved";
import { SaidLines } from "@/components/care/said-lines";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";

// A controlled sheet (bottom sheet on phones, centered panel on laptops) on the native <dialog>:
// Escape closes, focus stays inside and goes back to the opener after. Same look as components/care/sheet.tsx.
export function Dialog({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-labelledby={`${id}-t`} onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={cx("m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-[20px] border border-line bg-card p-0 text-ink shadow-[var(--shadow-pop)] backdrop:bg-ink/40",
        "md:m-auto md:max-h-[86dvh] md:rounded-[20px]", wide ? "md:w-[760px]" : "md:w-[600px]")}>
      <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-card px-4 py-2 md:px-6">
        <h2 id={`${id}-t`} className="min-w-0 flex-1 truncate">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="grid h-12 w-12 place-items-center rounded-[10px] hover:bg-soft">
          <Icon name="close" size={22} />
        </button>
      </div>
      <div className="p-4 pb-8 md:p-6">{open && children}</div>
    </dialog>
  );
}

/** Saved / not saved line. Words and an icon, not color alone. A save that carries a warning is never green. */
export function Note({ r, className }: { r: ({ ok: boolean } & Said) | null; className?: string }) {
  const good = r?.ok && !r.warn;
  return (
    <p role="status" aria-live="polite" className={cx(!r && "sr-only", r && "flex items-start gap-2 rounded-[12px] border px-3 py-2",
      r && (good ? "border-[#B9D8BF] bg-ok-soft" : "border-[#E7B8B1] bg-error-soft"), className)}>
      {r && <Icon name={good ? "check" : "alert"} className={cx("mt-0.5", good ? "text-ok" : "text-error")} />}
      {r ? <SaidLines said={r} /> : ""}
    </p>
  );
}

/** A table that isn't there yet: the screen says so plainly instead of failing. */
export function NotSwitchedOn({ what }: { what: string }) {
  return (
    <div role="status" className="grid gap-2 rounded-[16px] border border-gold-line bg-gold-soft p-4 md:p-5">
      <p className="flex items-center gap-2 font-semibold"><Icon name="clock" />{what} isn&apos;t switched on yet.</p>
      <p>Nothing is lost. It will work here as soon as it&apos;s turned on for your account.</p>
    </div>
  );
}

/** Progress bar with the words next to it (never color alone). */
export function Bar({ pct, label, tone = "teal" }: { pct: number; label: string; tone?: "teal" | "ok" | "warn" | "danger" }) {
  const fill = { teal: "bg-teal", ok: "bg-ok", warn: "bg-gold", danger: "bg-error" }[tone];
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}
      className="h-3 w-full overflow-hidden rounded-full border border-line bg-soft">
      <div className={cx("h-full rounded-full transition-[width] duration-300", fill)} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}
