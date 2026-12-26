"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { postAlert } from "../actions/post-alert";
import { TEXT } from "../config/limits";
import { ALERT, type HorseAlert } from "../domain/alert";
import type { StoryState } from "../domain/milestone";
import { Said } from "./said";

export function AlertForm({ animalId, alert, today }: { animalId: string; alert: HorseAlert | null; today: string }) {
  const [s, post, posting] = useActionState<StoryState, FormData>(postAlert, null);
  return (
    <form action={post} onSubmit={keepTyped(post)} className="grid gap-3 p-4 pt-1 sm:grid-cols-2">
      <input type="hidden" name="animal" value={animalId} />
      <div className="field"><label htmlFor="alert-kind">What happened</label>
        <select id="alert-kind" name="kind" defaultValue={alert?.kind ?? "missing"} className="input min-h-12">{ALERT.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      <div className="field"><label htmlFor="alert-seen">Last seen on</label><input id="alert-seen" name="seen" type="date" max={today} defaultValue={alert?.seen_on ?? today} className="input min-h-12" /></div>
      <div className="field sm:col-span-2"><label htmlFor="alert-place">Last seen at</label><input id="alert-place" name="place" maxLength={TEXT.seenAt} defaultValue={alert?.place ?? ""} className="input min-h-12" /></div>
      <div className="field sm:col-span-2"><label htmlFor="alert-details">Details</label>
        <textarea id="alert-details" name="details" rows={3} maxLength={TEXT.alert} defaultValue={alert?.details ?? ""} placeholder="For example: wearing a red halter, gate was cut, reward offered." className="input" /></div>
      <p className="text-muted sm:col-span-2">Every member can see this alert, also when the horse is private. It switches the horse&rsquo;s tag on so the poster can be scanned.</p>
      <div className="sm:col-span-2"><Button type="submit" variant="primary" disabled={posting}>{posting ? "Posting…" : alert ? "Update the alert" : "Post the alert"}</Button></div>
      <div className="sm:col-span-2"><Said s={s} /></div>
    </form>
  );
}
