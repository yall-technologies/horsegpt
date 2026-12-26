"use client";
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { saveTag } from "../actions/save-tag";
import { TEXT } from "../config/limits";
import type { StoryState } from "../domain/milestone";
import { Said } from "./said";

type Pick = { id: string; label: string };
type Tag = { is_on: boolean; picks_hidden: boolean; note: string | null; contact_ids: string[]; vet_ids: string[] };
const row = "flex min-h-12 items-center gap-3 rounded-[12px] border border-line bg-card px-3";
const box = "h-5 w-5 shrink-0 accent-teal";

/** What the halter tag shows. Nothing goes on it that isn't ticked or typed here. */
export function TagForm({ animalId, tag, contacts, vets }: { animalId: string; tag: Tag | null; contacts: Pick[]; vets: Pick[] }) {
  const [s, save, saving] = useActionState<StoryState, FormData>(saveTag, null);
  const list = (name: "contact" | "vet", legend: string, rows: Pick[], picked: string[], none: React.ReactNode) => (
    <fieldset className="grid gap-2">
      <legend className="mb-1 font-semibold">{legend}</legend>
      {rows.length ? rows.map((r) => <label key={r.id} className={row}><input type="checkbox" name={name} value={r.id} defaultChecked={picked.includes(r.id)} className={box} /><span className="long-text min-w-0">{r.label}</span></label>)
        : <p className="text-muted">{none}</p>}
    </fieldset>
  );
  return (
    <form action={save} onSubmit={keepTyped(save)} className="grid gap-4">
      <input type="hidden" name="animal" value={animalId} />
      {tag?.is_on && tag.picks_hidden && <p role="status" className="notice">An alert switched this tag on. It shows the horse, not your note or numbers. Save the tag to show them.</p>}
      <label className={row}><input type="checkbox" name="on" defaultChecked={tag?.is_on ?? true} className={box} /><span className="font-semibold">Tag is on</span></label>
      {list("contact", "People to call", contacts, tag?.contact_ids ?? [], <>No emergency contacts yet. <Link href="/tools/emergency">Add some</Link> first.</>)}
      {contacts.length > 0 && <p className="text-muted">Under 18? Your linked parent is told and gets the link.</p>}
      {list("vet", "Vet", vets, tag?.vet_ids ?? [], "No vet saved yet. Add your vet under the horse's health and schedule.")}
      <div className="field"><label htmlFor="tag-note">Handling, allergies and notes</label>
        <textarea id="tag-note" name="note" rows={3} maxLength={TEXT.tagNote} defaultValue={tag?.note ?? ""} placeholder="For example: No penicillin. Easy to catch with grain." className="input" /></div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={saving}>{saving ? "Saving…" : tag ? "Save tag" : "Make the tag"}</Button>
        {tag && <Button type="submit" name="do" value="new-code" disabled={saving}>Lost the tag? Make a new code</Button>}
      </div>
      <Said s={s} />
    </form>
  );
}
