"use client";
import Link from "next/link";
import { useActionState } from "react";
import { addDays } from "@/lib/care-dates";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { makeCard } from "../actions/make-card";
import { TEXT } from "../config/limits";
import { PARTS } from "../domain/card";
import type { StoryState } from "../domain/milestone";
import { Said } from "./said";

const row = "flex min-h-12 items-center gap-3 rounded-[12px] border border-line bg-card px-3";
const box = "h-5 w-5 shrink-0 accent-teal";

/** Make a link for a hauler, buyer or friend. Name, photo and looks always show; everything else is ticked here. */
export function CardForm({ animalId, contacts, today, daysFirst, daysMax }: { animalId: string; contacts: { id: string; label: string }[]; today: string; daysFirst: number; daysMax: number }) {
  const [s, make, making] = useActionState<StoryState, FormData>(makeCard, null);
  return (
    <form action={make} onSubmit={keepTyped(make)} className="grid gap-4">
      <input type="hidden" name="animal" value={animalId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="field"><label htmlFor="card-label">Who is it for?</label><input id="card-label" name="label" maxLength={TEXT.cardName} placeholder="For example: the hauler" autoComplete="off" className="input min-h-12" /></div>
        <div className="field"><label htmlFor="card-ends">Last day it opens</label><input id="card-ends" name="ends" type="date" min={today} max={addDays(today, daysMax)} defaultValue={addDays(today, daysFirst)} className="input min-h-12" /></div>
      </div>
      <fieldset className="grid gap-2"><legend className="mb-1 font-semibold">What it shows, besides the photo, name and looks</legend>
        {PARTS.map(([k, words]) => <label key={k} className={row}><input type="checkbox" name="part" value={k} className={box} />{words}</label>)}</fieldset>
      <fieldset className="grid gap-2"><legend className="mb-1 font-semibold">People to call</legend>
        {contacts.length ? contacts.map((c) => <label key={c.id} className={row}><input type="checkbox" name="contact" value={c.id} className={box} /><span className="long-text min-w-0">{c.label}</span></label>)
          : <p className="text-muted">No emergency contacts yet. <Link href="/tools/emergency">Add some</Link> first.</p>}
        {contacts.length > 0 && <p className="text-muted">Under 18? Your linked parent is told and gets the link.</p>}</fieldset>
      <div className="field"><label htmlFor="card-note">Note <span className="font-normal text-muted">optional</span></label><textarea id="card-note" name="note" rows={3} maxLength={TEXT.cardNote} placeholder="For example: loads best from the left, hay every 4 hours" className="input" /></div>
      <Button type="submit" variant="primary" disabled={making}>{making ? "Making…" : "Make the card"}</Button>
      <Said s={s} />
    </form>
  );
}
