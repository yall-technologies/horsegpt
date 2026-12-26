"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@core/ui";
import { changeRenewal } from "../actions/change-renewal";

/** Cancel in two taps, here in the app, and turn it back on the same way. The plan stays until the time already paid for ends. */
export function RenewalButton({ ending, until }: { ending: boolean; until: string | null }) {
  const router = useRouter();
  const [sure, setSure] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  const send = (renew: boolean) => start(async () => {
    const r = await changeRenewal(renew);
    setSure(false);
    setNote(r.ok
      ? { ok: true, text: renew ? "Your plan will renew again." : "Cancelled. You keep your plan until the time you paid for ends." }
      : { ok: false, text: r.error });
    if (r.ok) router.refresh();
  });
  return (
    <div className="grid gap-2">
      {sure ? (
        <div className="grid gap-2 rounded-[12px] border border-line bg-card p-3" role="group" aria-label="Cancel your plan">
          <p>{until ? <>You keep everything on this plan until <span>{until}</span>. After that you&rsquo;re on Free, and your horses, records and files stay yours.</> : "After it ends you're on Free, and your horses, records and files stay yours."}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="danger" size="sm" disabled={busy} onClick={() => send(false)}>{busy ? "Cancelling…" : "Yes, cancel my plan"}</Button>
            <Button size="sm" disabled={busy} onClick={() => setSure(false)}>Keep my plan</Button>
          </div>
        </div>
      ) : ending ? (
        <Button size="sm" icon="retry" disabled={busy} onClick={() => send(true)} className="justify-self-start">{busy ? "Saving…" : "Keep my plan after all"}</Button>
      ) : (
        <Button size="sm" variant="ghost" onClick={() => { setNote(null); setSure(true); }} className="justify-self-start">Cancel plan</Button>
      )}
      {note && <p role={note.ok ? "status" : "alert"} className={note.ok ? "font-semibold" : "error-box"}>{note.text}</p>}
    </div>
  );
}
