"use client";
import { useActionState, useState } from "react";
import { setContactAction, type ContactState } from "./set-contact";
import { Button } from "@core/ui";

// SO-07: the follow sheet. Share my name, phone and email with this page; texts need their own yes.
export function ContactSwitches({ profileId, pageName, share, text }: { profileId: string; pageName: string; share: boolean; text: boolean }) {
  const [s, action, pending] = useActionState<ContactState, FormData>(setContactAction, {});
  const [on, setOn] = useState(share);
  const box = "mt-1 size-6 shrink-0 accent-teal";
  return (
    <form action={action} className="grid gap-3 rounded-[14px] border border-line bg-side p-4" aria-label={`What ${pageName} gets from your follow`}>
      <input type="hidden" name="profile" value={profileId} />
      <label className="flex min-h-12 items-start gap-3">
        <input type="checkbox" name="share" defaultChecked={share} onChange={(e) => setOn(e.target.checked)} className={box} />
        <span><span className="font-semibold">Share my name, phone and email with {pageName}</span>
          <span className="block text-[14.5px] text-muted">They can add you to their contact list. Turn off any time.</span></span>
      </label>
      <label className="flex min-h-12 items-start gap-3">
        <input type="checkbox" name="text" defaultChecked={text} disabled={!on} className={box} />
        <span><span className="font-semibold">Texts from {pageName} are OK</span>
          <span className="block text-[14.5px] text-muted">Only with sharing on. Reply STOP to any text to end them.</span></span>
      </label>
      <Button type="submit" variant="secondary" size="sm" disabled={pending} className="justify-self-start">{pending ? "Saving…" : "Save"}</Button>
      <p role="status" className="text-[14.5px] empty:hidden">{s.error ?? (s.saved ? "Saved." : "")}</p>
    </form>
  );
}
