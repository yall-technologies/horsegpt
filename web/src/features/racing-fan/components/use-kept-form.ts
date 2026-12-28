"use client";
import { startTransition, useActionState, type FormEvent } from "react";
import { unstable_rethrow } from "next/navigation";
import type { ActionResult } from "@/components/community/action-form";

/** A form that stays on screen after saving, and keeps what was typed when it can't save. */
export function useKeptForm(action: (prev: ActionResult, f: FormData) => Promise<ActionResult>) {
  const [result, run, pending] = useActionState(async (prev: ActionResult, f: FormData) => {
    try { return await action(prev, f); } catch (e) {
      unstable_rethrow(e);
      return { ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again." };
    }
  }, null);
  // React clears a form after an action it runs itself, so post by hand.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    startTransition(() => run(f));
  };
  return { result, pending, formProps: { action: run, onSubmit } };
}
