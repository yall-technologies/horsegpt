"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import type { IconName } from "@/components/ui/icons";
import type { LearnResult } from "@/app/(app)/learn/actions";

// A button that runs one server action, says what happened, then refreshes (or goes to `then`).
// confirm: needs a second tap within 5 s (for deletes).
export function ActionButton({ run, label, busyLabel, icon, variant = "secondary", size = "sm", confirm, then, className }: {
  run: () => Promise<LearnResult>; label: string; busyLabel?: string; icon?: IconName; variant?: ButtonVariant; size?: ButtonSize;
  confirm?: string; then?: string; className?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [armed, setArmed] = useState(false);
  const [msg, setMsg] = useState<LearnResult>(null);
  function click() {
    if (confirm && !armed) { setArmed(true); setTimeout(() => setArmed(false), 5000); return; }
    setArmed(false);
    start(async () => {
      let r: LearnResult;
      try { r = await run(); } catch { r = { ok: false, message: "No signal, or the server didn't answer. Try again." }; }
      setMsg(r);
      if (r?.ok) { if (then) router.push(then); else router.refresh(); }
    });
  }
  return (
    <span className="inline-grid gap-1">
      <Button type="button" variant={armed ? "danger" : variant} size={size} icon={icon} onClick={click} disabled={pending} aria-busy={pending} className={className}>
        {pending ? (busyLabel ?? "Working…") : armed ? confirm : label}
      </Button>
      <span role="status" aria-live="polite" className={msg && !msg.ok ? "text-[14px] text-error" : "sr-only"}>{msg?.message ?? ""}</span>
    </span>
  );
}
