"use client";
import { startTransition, useActionState } from "react";
import { Button } from "@core/ui";
import { URGENCY } from "../domain/desk-view";
import { setDeskAction } from "../services/desk-set-action";
import type { FormState } from "./reason-form";

export function DeskSetForm({ id, assigned, urgency, labels, staff }: {
  id: string; assigned: string; urgency: string; labels: string; staff: { id: string; name: string }[];
}) {
  const [s, run, pending] = useActionState<FormState, FormData>(setDeskAction, {});
  return (
    <form className="grid gap-3" onSubmit={(e) => {
      e.preventDefault();
      if (pending) return;
      const fd = new FormData(e.currentTarget);
      startTransition(() => run(fd));
    }}>
      <input type="hidden" name="id" value={id} />
      <div className="field">
        <label htmlFor="desk-who">Given to</label>
        <select id="desk-who" name="assigned" className="input" defaultValue={assigned}>
          <option value="">Nobody</option>
          {staff.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="desk-urgency">How urgent</label>
        <select id="desk-urgency" name="urgency" className="input" defaultValue={urgency}>
          {URGENCY.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="desk-labels">Labels <span className="font-normal text-muted">(optional)</span></label>
        <input id="desk-labels" name="labels" className="input" defaultValue={labels} aria-describedby="desk-labels-hint" />
        <span id="desk-labels-hint" className="hint">Put a comma between labels.</span>
      </div>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.done && <p role="status" className="font-semibold text-ok">{s.done}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
    </form>
  );
}
