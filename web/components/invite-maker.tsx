"use client";
import { useActionState, useState } from "react";
import { makeInvite, markSent, type InviteState } from "@/app/(app)/invite/actions";

export function InviteMaker() {
  const [s, action, pending] = useActionState<InviteState, FormData>(makeInvite, {});
  const [copied, setCopied] = useState<string | null>(null);
  const full = s.link ? (s.link.startsWith("http") ? s.link : `${typeof window !== "undefined" ? window.location.origin : ""}${s.link}`) : "";
  const message = `You're invited to HorseGPT. This link is just for you (${s.email}) and works once: ${full}`;

  async function copy() {
    await navigator.clipboard.writeText(full);
    setCopied(full);
    if (s.id) await markSent(s.id, "copy");
  }
  return (
    <div className="grid gap-4">
      <form action={action} className="grid gap-3 max-w-xl" noValidate>
        {s.error && <p role="alert" className="error-box">{s.error}</p>}
        <div className="field">
          <label htmlFor="email">Their email</label>
          <span className="hint" id="inv-hint">The link only works for this email, and only once.</span>
          <input id="email" name="email" type="email" className="input" required aria-describedby="inv-hint" />
        </div>
        <div className="field">
          <label htmlFor="label">Note for you (optional)</label>
          <input id="label" name="label" className="input" maxLength={60} placeholder="For example: met at the Ogden barrel race" />
        </div>
        <button className="btn btn-primary justify-self-start" disabled={pending}>{pending ? "Making link…" : "Make invite link"}</button>
      </form>
      {s.link && (
        <div className="panel p-4 grid gap-3" role="status">
          <p className="font-semibold">Invite link for {s.email} is ready.</p>
          <p className="long-text num bg-sand rounded-lg p-2">{full}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={copy}>{copied === full ? "Copied" : "Copy link"}</button>
            <a className="btn btn-secondary" href={`sms:?&body=${encodeURIComponent(message)}`} onClick={() => s.id && markSent(s.id, "text")}>Send by text</a>
            <a className="btn btn-secondary" href={`mailto:${s.email}?subject=${encodeURIComponent("Your HorseGPT invite")}&body=${encodeURIComponent(message)}`} onClick={() => s.id && markSent(s.id, "email")}>Send by email</a>
          </div>
          <p className="text-sm text-muted">Sending opens your own phone’s text or email app. HorseGPT doesn’t send anything for you.</p>
        </div>
      )}
    </div>
  );
}
