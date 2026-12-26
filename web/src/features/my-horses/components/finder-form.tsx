"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { tellOwner } from "../actions/tell-owner";
import { TEXT } from "../config/limits";
import type { StoryState } from "../domain/milestone";
import { Said } from "./said";

export function FinderForm({ token, name }: { token: string; name: string }) {
  const [s, send, sending] = useActionState<StoryState, FormData>(tellOwner, null);
  if (s?.ok) return <Said s={s} />;
  return (
    <form action={send} onSubmit={keepTyped(send)} className="grid gap-3">
      <input type="hidden" name="token" value={token} />
      <div className="field"><label htmlFor="finder-body">Your note</label><textarea id="finder-body" name="body" rows={3} maxLength={TEXT.finderNote} placeholder={`For example: ${name} is in my pasture and looks fine.`} className="input" /></div>
      <div className="field"><label htmlFor="finder-place">Where the horse is</label><input id="finder-place" name="place" maxLength={TEXT.seenAt} className="input min-h-12" /></div>
      <div className="field"><label htmlFor="finder-reach">How the owner can reach you <span className="font-normal text-muted">if you want a call back</span></label>
        <input id="finder-reach" name="reach" maxLength={TEXT.reach} autoComplete="tel" placeholder="Phone or email" className="input min-h-12" /></div>
      <Button type="submit" variant="primary" disabled={sending}>{sending ? "Sending…" : "Send to the owner"}</Button>
      <Said s={s} />
    </form>
  );
}
