"use client";
import { useActionState } from "react";
import { optOutAction, type FormState } from "@/lib/data/social-actions";
import { buttonClass } from "@/components/ui";

// SOC-12: one switch to leave every business client list (and keep new ones from adding you).
export function OptOutForm({ optedOut }: { optedOut: boolean }) {
  const [s, action, pending] = useActionState<FormState, FormData>(optOutAction, {});
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="on" value={optedOut ? "0" : "1"} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.done && !s.error && <p role="status" className="font-semibold text-ok">Saved.</p>}
      <button type="submit" disabled={pending} className={buttonClass(optedOut ? "secondary" : "danger", "md", "w-full sm:w-auto sm:justify-self-start")}>
        {pending ? "Saving…" : optedOut ? "Let businesses add me again" : "Opt out of all businesses"}
      </button>
    </form>
  );
}
