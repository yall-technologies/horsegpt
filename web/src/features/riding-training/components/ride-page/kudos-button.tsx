"use client";
import { useActionState } from "react";
import { Button } from "@core/ui/button";
import { rideKudosAction } from "../../actions/ride-kudos";
import type { FormResult } from "../../data/action-shared";

/** "Well done" on a ride: press to give it, press again to take it back. */
export function KudosButton({ logId, given, count, about }: { logId: string; given: boolean; count: number; about: string }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(rideKudosAction, null);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="id" value={logId} /><input type="hidden" name="on" value={given ? "0" : "1"} />
      <Button type="submit" size="sm" variant={given ? "primary" : "secondary"} icon={given ? "check" : undefined} aria-pressed={given} aria-label={`Well done, ${about}`} disabled={pending}>Well done</Button>
      <span className="text-[15px] text-muted" aria-live="polite">{count} said well done{given ? ", you too" : ""}</span>
      {result && !result.ok && <span role="alert" className="text-error">{result.message}</span>}
    </form>
  );
}
