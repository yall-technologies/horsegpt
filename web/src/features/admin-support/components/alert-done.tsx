"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { handleAlertAction } from "../services/handle-alert-action";

export function AlertDone({ id, what }: { id: string; what: string }) {
  const [s, run, pending] = useActionState(handleAlertAction, null);
  return (
    <form action={run} className="grid gap-1">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="secondary" disabled={pending}>{pending ? "Saving…" : "Mark handled"}<span className="sr-only">: {what}</span></Button>
      {s?.error && <p role="alert" className="text-[14px] text-error">{s.error}</p>}
    </form>
  );
}
