"use client";
import { useActionState, useId } from "react";
import Link from "next/link";
import { appealAction, type FormState } from "@/lib/data/social-actions";
import { buttonClass } from "@/components/ui";

// "Ask us to look again" on a hidden post or comment. Sends a support ticket with the rule and the item.
export function AppealForm({ kind, id, reason }: { kind: "post" | "comment"; id: string; reason: string }) {
  const [s, action, pending] = useActionState<FormState, FormData>(appealAction, {});
  const key = useId();
  if (s.done) {
    return <p role="status" className="rounded-[12px] border border-line bg-card px-4 py-3 text-[15px]">Appeal sent. A person will look again and answer in <Link href="/support" className="underline">Support</Link>, usually within 2 working days.</p>;
  }
  return (
    <details>
      <summary className={buttonClass("secondary", "sm", "list-none [&::-webkit-details-marker]:hidden")}>Ask us to look again</summary>
      <form action={action} className="mt-2 grid gap-3 rounded-[14px] border border-line bg-card p-4">
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="reason" value={reason} />
        <div className="field">
          <label htmlFor={`${key}-note`}>Why should it come back? (optional)</label>
          <textarea id={`${key}-note`} name="note" rows={3} maxLength={1500} className="input" />
        </div>
        {s.error && <p role="alert" className="error-box">{s.error}</p>}
        <button type="submit" disabled={pending} className={buttonClass("primary", "md", "justify-self-start")}>{pending ? "Sending…" : "Send appeal"}</button>
      </form>
    </details>
  );
}
