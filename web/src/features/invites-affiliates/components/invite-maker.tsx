"use client";
import { useActionState, useState } from "react";
import { makeInvite } from "../actions/make-invite";
import type { InviteState } from "../domain/types";
import { Button } from "@core/ui";
import type { TeamPageRow } from "../domain/invite-program";
import { InviteReady } from "./invite-ready";
import { PickContactButton } from "./pick-contact-button";
import { TeamChoice } from "./team-choice";

// Make a one-time invite link for one email, then copy it, share it, or send it from your own phone.
export function InviteMaker({ phoneOn = false, pages = [] }: { phoneOn?: boolean; pages?: TeamPageRow[] }) {
  const [s, action, pending] = useActionState<InviteState, FormData>(makeInvite, {});
  const [typed, setTyped] = useState("");
  const [note, setNote] = useState("");
  const toNumber = phoneOn && typed.trim() !== "" && !typed.includes("@");
  const big = "input min-h-14 text-[17px] md:min-h-12 md:text-base";
  return (
    <div className="grid gap-4">
      <form action={action} className="grid max-w-xl gap-4" noValidate>
        {s.error && <p role="alert" className="error-box">{s.error}</p>}
        <PickContactButton phoneOn={phoneOn} onPick={(c) => { setTyped(c.to); setNote((n) => n || c.name); }} />
        <div className="field">
          <label htmlFor="email">{phoneOn ? "Their cell number or email" : "Their email"}</label>
          <input id="email" name="email" type={phoneOn ? "text" : "email"} inputMode={phoneOn ? "text" : "email"} autoComplete="off" className={big} required aria-describedby="inv-hint"
            value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={phoneOn ? "512 555 0123" : undefined} />
          <span className="hint" id="inv-hint">{phoneOn
            ? "The link only works for this number or email, and only once. Outside the US and Canada, start a number with + and the country code."
            : "The link only works for this email, and only once."}</span>
        </div>
        <div className="field">
          <label htmlFor="label">Note for you <span className="font-normal text-muted">(optional)</span></label>
          <input id="label" name="label" className={big} maxLength={60} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Met at the Ogden barrel race" />
        </div>
        {!toNumber && <label className="flex items-start gap-3 text-[16px]">
          <input type="checkbox" name="send_email" defaultChecked className="mt-1 size-5" />
          <span>Email the invite for me <span className="block text-[14.5px] text-muted">HorseGPT sends it from updates.horsegpt.com. You can still copy or text the link too.</span></span>
        </label>}
        {!toNumber && <TeamChoice pages={pages} />}
        <Button type="submit" variant="primary" icon="link" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
          {pending ? "Making link…" : "Make invite link"}
        </Button>
      </form>
      <InviteReady s={s} />
    </div>
  );
}
