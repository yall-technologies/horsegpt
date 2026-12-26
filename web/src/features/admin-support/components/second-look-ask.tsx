"use client";
import { useActionState, useId } from "react";
import { Button } from "@core/ui";
import { secondLookAskAction, type AskState } from "../services/second-look-ask-action";

export function SecondLookAsk({ reportId }: { reportId: string }) {
  const [s, action, pending] = useActionState<AskState, FormData>(secondLookAskAction, {});
  const id = useId();
  if (s.done) return <p role="status" className="notice">Sent. Someone will look again and answer you here.</p>;
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="report_id" value={reportId} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="field">
        <label htmlFor={id}>Why do you think this is wrong?</label>
        <textarea id={id} name="body" className="input" rows={3} defaultValue={s.body} required minLength={3} maxLength={1000} aria-describedby={`${id}-hint`} />
        <span id={`${id}-hint`} className="hint">You can ask one time for this, so say all you want staff to know.</span>
      </div>
      <Button type="submit" variant="primary" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
        {pending ? "Sending…" : "Ask for a second look"}
      </Button>
    </form>
  );
}
