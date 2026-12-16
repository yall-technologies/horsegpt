"use client";
import { useActionState, useId, useState } from "react";
import { saveNoteAction, type NoteState } from "@/app/(app)/sales/actions";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/icons";

// My private note and 1-5 rating on one catalog lot. Closed until asked for; once saved it shows as one line
// with "Edit note".
export function NoteForm({ sale, lot, horse, note, rating }: { sale: string; lot: string; horse: string; note: string | null; rating: number | null }) {
  const [state, run, pending] = useActionState<NoteState, FormData>(saveNoteAction, null);
  const saved = state?.ok ? { note: state.note ?? "", rating: state.rating ?? null } : note ? { note, rating } : null;
  const [editing, setEditing] = useState(false);
  const [seen, setSeen] = useState<NoteState>(null); // the saved result the member chose to edit again
  const [stars, setStars] = useState<number | null>(rating);
  const id = useId();
  const showForm = editing && !(state?.ok && state !== seen);

  if (!showForm && !saved) {
    return (
      <Button size="sm" variant="secondary" icon="pencil" className="justify-self-start" onClick={() => { setSeen(state); setEditing(true); }}>
        Rate or add a note<span className="sr-only"> for hip {lot}</span>
      </Button>
    );
  }
  if (!showForm && saved) {
    return (
      <div className="grid gap-1 rounded-[12px] border border-line bg-side px-3 py-2">
        {state?.ok && state !== seen && <p role="status" className="flex items-center gap-1.5 text-[14.5px] font-semibold"><Icon name="check" size={18} className="text-ok" />{state.message}</p>}
        <p className="text-[15px]"><span className="font-semibold">My note{saved.rating ? `, ${saved.rating} of 5` : ""}:</span> <span className="long-text">{saved.note}</span></p>
        <Button size="sm" variant="ghost" icon="pencil" className="-mx-2 justify-self-start" onClick={() => { setSeen(state); setEditing(true); }}>
          Edit note<span className="sr-only"> on hip {lot}</span></Button>
      </div>
    );
  }
  return (
    <form action={run} className="grid gap-2 rounded-[12px] border border-line bg-side p-3">
      <input type="hidden" name="sale" value={sale} />
      <input type="hidden" name="lot" value={lot} />
      <input type="hidden" name="horse" value={horse} />
      <fieldset className="grid gap-1">
        <legend className="text-[15px] font-semibold">My rating for hip {lot}</legend>
        <div className="flex flex-wrap gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={cx("grid h-12 min-w-12 cursor-pointer place-items-center rounded-[10px] border-[1.5px] px-3 font-semibold num has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-teal",
              stars === n ? "border-teal bg-teal text-white" : "border-line bg-card text-ink hover:bg-soft")}>
              <input type="radio" name="rating" value={n} checked={stars === n} onChange={() => setStars(n)} className="sr-only" />
              {n}<span className="sr-only"> of 5</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor={`${id}-n`} className="text-[15px] font-semibold">My note (only you see it)</label>
      <textarea id={`${id}-n`} name="note" autoFocus={editing} defaultValue={note ?? ""} maxLength={2000} rows={2} placeholder="Walk, conformation, what to ask at the sale"
        className="input min-h-20 py-2.5 text-[16px]" />
      {state && !state.ok && state !== seen && <p role="alert" className="rounded-[10px] border border-[#E7B8B1] bg-error-soft px-3 py-2 font-semibold">{state.message}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" size="sm" disabled={pending} aria-busy={pending}>{pending ? "Saving…" : "Save note"}</Button>
        <Button size="sm" variant="ghost" onClick={() => { setSeen(state); setEditing(false); }}>Cancel</Button>
      </div>
    </form>
  );
}
