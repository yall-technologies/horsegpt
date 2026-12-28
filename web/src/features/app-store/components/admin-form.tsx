"use client";
import { startTransition, useState, type ReactNode } from "react";
import { StudioReasonForm, type StudioFormState } from "@features/admin-studio";
import { useSaid } from "./admin-said";

export type AdminAction = (s: StudioFormState, f: FormData) => Promise<StudioFormState>;

/** The reason form, ready for another change after a save. The "saved" words go to AdminSaid. */
export function AdminForm({ action, hidden, submit, children }: {
  action: AdminAction; hidden: Record<string, string>; submit: string; children?: ReactNode;
}) {
  const say = useSaid();
  const [saves, setSaves] = useState(0);
  const run: AdminAction = async (state, form) => {
    say("");
    const result = await action(state, form);
    if (!result.done) return result;
    say(result.done);
    startTransition(() => setSaves((n) => n + 1));
    return {};
  };
  return <StudioReasonForm key={saves} action={run} hidden={hidden} submit={submit}>{children}</StudioReasonForm>;
}
