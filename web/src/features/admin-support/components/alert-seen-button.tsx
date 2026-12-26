"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { alertSeenAction } from "../services/alert-seen-action";
import type { FormState } from "./reason-form";

export function AlertSeenButton({ id, what }: { id: string; what: string }) {
  const [s, run, pending] = useActionState<FormState, FormData>(alertSeenAction, {});
  return (
    <form action={run} className="grid justify-items-start gap-2">
      <input type="hidden" name="alert" value={id} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <Button type="submit" size="sm" disabled={pending || Boolean(s.done)} aria-label={`Seen: ${what}`}>
        {pending ? "Saving…" : s.done ?? "Seen"}
      </Button>
    </form>
  );
}
