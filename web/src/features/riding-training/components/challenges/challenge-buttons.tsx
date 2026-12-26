"use client";
import { useActionState } from "react";
import { Button } from "@core/ui/button";
import { ConfirmButton } from "@core/ui/confirm-button";
import { challengeChangeAction } from "../../actions/challenge-change";
import type { FormResult } from "../../data/action-shared";

export function ChallengeButtons({ id, title, joined, mine, over, leavePage }: { id: string; title: string; joined: boolean; mine: boolean; over: boolean; leavePage?: boolean }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(challengeChangeAction, null);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="id" value={id} />
      {leavePage && <input type="hidden" name="leavePage" value="1" />}
      <div className="flex flex-wrap gap-2">
        {!joined && !over && <Button type="submit" variant="primary" name="do" value="join" disabled={pending} aria-label={`Join ${title}`}>Join</Button>}
        {joined && !over && <Button type="submit" name="do" value="leave" disabled={pending} aria-label={`Leave ${title}`}>Leave</Button>}
        {mine && <ConfirmButton label="Remove" confirmLabel="Tap again to remove" className="btn btn-secondary min-h-12" name="do" value="remove" aria={`Remove ${title}`} disabled={pending} />}
      </div>
      <p role="status" aria-live="polite" className={result ? "font-semibold" : "sr-only"}>{result?.message ?? ""}</p>
    </form>
  );
}
