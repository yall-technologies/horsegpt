"use client";
import { useActionState, useState } from "react";
import { closeAccountAction, type CloseState } from "../services/close-account-action";
import { Button } from "@core/ui";

// Close my account: it stops at once and can be reactivated for 90 days. After that it is kept, closed, unless the Admin setting delete_closed_accounts is on.
export function CloseAccountForm() {
  const [s, run, pending] = useActionState<CloseState, FormData>(closeAccountAction, {});
  const [confirm, setConfirm] = useState("");
  return (
    <form action={run} className="grid gap-3">
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="field">
        <label htmlFor="close-why">Why are you leaving? <span className="font-normal text-muted">(optional)</span></label>
        <textarea id="close-why" name="reason" className="input" rows={2} maxLength={500} />
      </div>
      <div className="field">
        <label htmlFor="close-confirm">Type CLOSE to confirm</label>
        <input id="close-confirm" name="confirm" className="input" autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </div>
      <Button type="submit" variant="danger" disabled={pending || confirm.trim().toUpperCase() !== "CLOSE"} className="w-full sm:w-auto sm:justify-self-start">{pending ? "Closing…" : "Close my account"}</Button>
    </form>
  );
}
