"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { askParentToSell, type AskState } from "../actions/ask-parent-to-sell";

export function AskParentButton({ again }: { again: boolean }) {
  const [state, run, pending] = useActionState<AskState>(askParentToSell, null);
  return (
    <form action={run} className="grid gap-2">
      <div><Button type="submit" variant={again ? "secondary" : "primary"} disabled={pending}>{again ? "Ask again" : "Ask my parent or guardian"}</Button></div>
      <p role="status" aria-live="polite" className="font-semibold">{state?.message}</p>
    </form>
  );
}
