"use client";
import { useActionState, useId } from "react";
import { pickAction } from "../actions/fan-pick";
import { scoreAction } from "../actions/fan-score";
import type { FormState } from "@/app/(app)/groups/actions";
import { Button } from "@core/ui";

const SCORE_CHARS = 7;

// Pick or take off one horse-and-rider pair (fantasy). Errors show right under the button.
export function PickButton({ event, horse, rider, picked, disabled }: { event: string; horse: string; rider: string | null; picked: boolean; disabled?: boolean }) {
  const [s, run, pending] = useActionState<FormState, FormData>(pickAction, {});
  const who = [horse, rider].filter(Boolean).join(" and ");
  return (
    <form action={run} className="grid justify-items-end gap-1">
      <input type="hidden" name="event" value={event} />
      <input type="hidden" name="horse" value={horse} />
      <input type="hidden" name="rider" value={rider ?? ""} />
      {picked && <input type="hidden" name="remove" value="1" />}
      <Button type="submit" size="sm" variant={picked ? "secondary" : "primary"} icon={picked ? "close" : "plus"} disabled={pending || disabled}
        aria-label={picked ? `Take off ${who} from your picks` : `Pick ${who}`}>
        {pending ? "Saving…" : picked ? "Take off" : "Pick"}
      </Button>
      {s.error && <p role="alert" className="max-w-[240px] text-right text-[14px] text-error">{s.error}</p>}
    </form>
  );
}

// Score one run along with the judges.
export function ScoreForm({ run, horse, current }: { run: string; horse: string; current: number | null }) {
  const [s, act, pending] = useActionState<FormState, FormData>(scoreAction, {});
  const id = useId();
  return (
    <form action={act} className="grid gap-1">
      <input type="hidden" name="run" value={run} />
      <div className="flex items-end gap-2">
        <div className="field">
          <label htmlFor={id} className="text-[14px]">Your score for {horse}</label>
          <input id={id} name="score" inputMode="decimal" defaultValue={current ?? ""} maxLength={SCORE_CHARS} required className="input w-28" placeholder="72.5" />
        </div>
        <Button type="submit" size="sm" variant="primary" disabled={pending}>{pending ? "Saving…" : current == null ? "Save" : "Change"}</Button>
      </div>
      {s.error && <p role="alert" className="text-[14px] text-error">{s.error}</p>}
      {s.done && <p role="status" className="text-[14px] text-muted">Saved.</p>}
    </form>
  );
}
