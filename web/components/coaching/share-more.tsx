"use client";
import { useActionState } from "react";
import { shareWithCoach, type CoachState } from "@/app/(app)/coaching/actions";
import { Button } from "@/components/ui";

export function ShareWithCoach({ logId }: { logId: string }) {
  const [s, run, pending] = useActionState<CoachState, FormData>(shareWithCoach, {});
  return (
    <form action={run} className="grid gap-3">
      <input type="hidden" name="log" value={logId} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.done && <p role="status" className="text-ok">{s.done}</p>}
      <div className="field"><label htmlFor="sm-no">Another coach&rsquo;s member number</label>
        <input id="sm-no" name="coach_no" className="input" inputMode="numeric" pattern="[0-9]*" required maxLength={12} /></div>
      <div className="field"><label htmlFor="sm-note">Note <span className="font-normal text-muted">(optional)</span></label>
        <input id="sm-note" name="note" className="input" maxLength={500} /></div>
      <Button type="submit" size="sm" disabled={pending} className="sm:justify-self-start">{pending ? "Sharing…" : "Share"}</Button>
    </form>
  );
}
