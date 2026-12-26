"use client";
import { useActionState } from "react";
import { Button, ConfirmButton, buttonClass } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { fmtDay } from "@/lib/care-dates";
import { addPedigreeNote, type NoteState } from "../actions/add-pedigree-note";
import { removePedigreeNote } from "../actions/remove-pedigree-note";
import { TEXT } from "../config/limits";
import type { PedigreeNote } from "../domain/pedigree-note";

export function PedigreeNotes({ horseRef, notes, failed }: { horseRef: string; notes: PedigreeNote[]; failed: boolean }) {
  const [s, add, adding] = useActionState<NoteState, FormData>(addPedigreeNote, null);
  return (
    <section aria-labelledby="ped-notes" className="grid gap-3" data-testid="pedigree-notes">
      <h3 id="ped-notes">Pedigree notes</h3>
      {failed && <p role="alert" className="error-box">Notes didn&rsquo;t load. Reload the page to try again.</p>}
      {notes.length > 0 && (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
          {notes.map((n) => (
            <li key={n.id} className="grid gap-1 px-4 py-3">
              <p className="long-text whitespace-pre-wrap">{n.body}</p>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[15px] text-muted">
                <span>{[n.mine ? "You" : n.who ?? "A member", fmtDay(n.at.slice(0, "2000-01-01".length)), n.shared ? "Shared with members" : "Only you"].join(" · ")}</span>
                {n.mine && <form action={removePedigreeNote}><input type="hidden" name="id" value={n.id} /><ConfirmButton className={buttonClass("secondary")} label="Remove" confirmLabel="Tap again to remove" aria="Remove this note" /></form>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <details className="rounded-[14px] border border-line bg-side">
        <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">Add a pedigree note</summary>
        <form key={notes.length} action={add} onSubmit={keepTyped(add)} className="grid gap-3 p-4 pt-1">
          <input type="hidden" name="ref" value={horseRef} />
          <div className="field"><label htmlFor="ped-note">Note</label><textarea id="ped-note" name="body" rows={3} maxLength={TEXT.note} className="input" /></div>
          <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="shared" className="h-5 w-5" />Share this note with members</label>
          <Button type="submit" variant="primary" disabled={adding} className="max-sm:w-full sm:justify-self-start">{adding ? "Saving…" : "Save note"}</Button>
        </form>
      </details>
      {s && <p role={s.ok ? "status" : "alert"} className={s.ok ? "notice" : "error-box"}>{s.message}</p>}
    </section>
  );
}
