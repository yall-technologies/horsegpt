"use client";
import { useOptimistic, useState, useTransition } from "react";
import { toggleSaveAction } from "@/app/(app)/events/actions";
import { Button } from "@/components/ui/button";

// Save / Saved toggle: flips at once (optimistic), then confirms or flips back with a reason.
export function SaveButton({ eventId, saved, name }: { eventId: string; saved: boolean; name: string }) {
  const [real, setReal] = useState(saved);
  const [shown, setShown] = useOptimistic(real);
  const [msg, setMsg] = useState("");
  const [, start] = useTransition();
  const flip = () => start(async () => {
    const next = !shown;
    setShown(next);
    let r: { ok: boolean; message: string };
    try { r = await toggleSaveAction(eventId, next); } catch { r = { ok: false, message: "No signal. Try again." }; }
    if (r.ok) setReal(next);
    setMsg(r.ok ? r.message : `Not saved. ${r.message}`);
  });
  return (
    <div className="grid justify-items-start gap-1">
      <Button variant={shown ? "secondary" : "primary"} icon={shown ? "check" : "heart"} onClick={flip} aria-pressed={shown}>
        {shown ? "Saved" : "Save event"}<span className="sr-only">: {name}</span>
      </Button>
      <p role="status" aria-live="polite" className="text-[14px] text-muted">{msg}</p>
    </div>
  );
}
