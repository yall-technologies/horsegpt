"use client";
import { useState } from "react";
import { Button } from "@core/ui";
import { REASON_WORDS, type PlanAction, type PlanChange } from "../domain/plan-change";

type Props = { now: PlanChange; ends: string; busy: boolean; onSend: (a: PlanAction) => void; onClose: () => void };
const NOTE_MAX = 1000;

/** The reason is optional: cancelling never depends on giving one. */
export function CancelForm({ now, ends, busy, onSend, onClose }: Props) {
  const [reason, setReason] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const reasons = now.reasons.filter((r) => REASON_WORDS[r]);
  return (
    <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); onSend({ action: "cancel", reason, comment }); }}>
      {reasons.length > 0 && (
        <fieldset className="grid gap-1">
          <legend className="font-bold">Why are you leaving? (You can skip this.)</legend>
          {reasons.map((r) => (
            <label key={r} className="flex min-h-12 cursor-pointer items-center gap-3">
              <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} className="size-5 accent-teal" />{REASON_WORDS[r]}
            </label>
          ))}
        </fieldset>
      )}
      <div className="field">
        <label htmlFor="cancel-note">Anything else we should know?</label>
        <textarea id="cancel-note" className="input min-h-24" maxLength={NOTE_MAX} value={comment} onChange={(e) => setComment(e.target.value)} />
      </div>
      <p className="text-[15px] text-muted">You keep {now.plan_name} until {ends}, then move to Free. Nothing you saved is deleted.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={busy}>{busy ? "Cancelling…" : `Cancel ${now.plan_name}`}</Button>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Never mind</Button>
      </div>
    </form>
  );
}
