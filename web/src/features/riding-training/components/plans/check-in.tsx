"use client";
import { useId, useState } from "react";
import { Badge } from "@core/ui/badge";
import { Button } from "@core/ui/button";
import { ConfirmButton } from "@core/ui/confirm-button";
import { Field, FormNote, Select, TextArea } from "@/components/care/fields";
import { logPlanItemAction } from "../../actions/log-plan-item";
import { planSkipAction } from "../../actions/plan-skip";
import { planUndoAction } from "../../actions/plan-undo";
import { HOW_LABEL } from "../../domain/ride-kinds";
import type { ItemState } from "../../domain/plan-progress";
import { useRideAction } from "./use-ride-action";

type At = { planId: string; week: number; item: number };
const Hidden = ({ at }: { at: At }) => (
  <>
    <input type="hidden" name="id" value={at.planId} />
    <input type="hidden" name="week" value={at.week} />
    <input type="hidden" name="item" value={at.item} />
  </>
);

/** Done or skipped for one planned session, and taking that back. */
export function CheckIn({ at, state, label }: { at: At; state: ItemState; label: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [done, doneAction, saving] = useRideAction(logPlanItemAction);
  const [skip, skipAction, skipping] = useRideAction(planSkipAction);
  const [undo, undoAction] = useRideAction(planUndoAction);
  const failed = [done, skip, undo].find((r) => r && !r.ok) ?? null;
  return (
    <div className="grid w-full gap-2">
      <div className="flex flex-wrap items-center gap-2" aria-live="polite">
        {state.status && <Badge tone={state.status === "done" ? "ok" : "neutral"}>{state.status === "done" ? "Done" : "Skipped"}</Badge>}
        {state.checked && (
          <form action={undoAction}>
            <Hidden at={at} />
            <ConfirmButton label="Undo" confirmLabel="Tap again to undo" className="btn btn-secondary min-h-12" />
          </form>
        )}
        {!state.status && (
          <>
            <Button type="button" variant="primary" icon="check" aria-expanded={open} onClick={() => setOpen((o) => !o)}>Done<span className="sr-only">: {label}</span></Button>
            <form action={skipAction}>
              <Hidden at={at} />
              <Button type="submit" variant="secondary" disabled={skipping}>Skipped<span className="sr-only">: {label}</span></Button>
            </form>
          </>
        )}
      </div>
      {open && !state.status && (
        <form action={doneAction} className="grid gap-3 rounded-[12px] border border-line bg-side p-3">
          <Hidden at={at} />
          <Field label="How did it go? (optional)" htmlFor={`${id}-how`}>
            <Select id={`${id}-how`} name="how" defaultValue="">
              <option value="">Not said</option>
              {Object.entries(HOW_LABEL).map(([n, words]) => <option key={n} value={n}>{n} · {words}</option>)}
            </Select>
          </Field>
          <Field label="Note (optional)" htmlFor={`${id}-note`}>
            <TextArea id={`${id}-note`} name="note" maxLength={500} />
          </Field>
          <Button type="submit" variant="primary" disabled={saving} className="justify-self-start">{saving ? "Saving…" : "Save to my log"}</Button>
        </form>
      )}
      {failed && <FormNote result={failed} />}
    </div>
  );
}
