"use client";
import { CoachPicker } from "@/components/coaching/coach-picker";
import { useActionState } from "react";
import { shareWithCoach } from "../../actions/share-with-coach";
import type { CoachState } from "../../actions/share-ride";
import { Button } from "@core/ui";

export function ShareWithCoach({ logId }: { logId: string }) {
  const [s, run, pending] = useActionState<CoachState, FormData>(shareWithCoach, {});
  return (
    <form action={run} className="grid gap-3">
      <input type="hidden" name="log" value={logId} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.done && <p role="status" className="text-ok">{s.done}</p>}
      <CoachPicker idPrefix="sm" label="Another coach" />
      <div className="field"><label htmlFor="sm-note">Note <span className="font-normal text-muted">(optional)</span></label>
        <input id="sm-note" name="note" className="input" maxLength={500} /></div>
      <Button type="submit" size="sm" disabled={pending} className="sm:justify-self-start">{pending ? "Sharing…" : "Share"}</Button>
    </form>
  );
}
