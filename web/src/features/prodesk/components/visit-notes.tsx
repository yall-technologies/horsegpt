"use client";
import { useId, useState, useTransition } from "react";
import { Button } from "@core/ui/button";
import { draftVisit } from "../actions/draft-visit";
import { NOTES_MAX } from "../domain/lengths";
import { NOTE_KEYS, NOTE_LABELS, type Notes } from "../domain/visit-item";

/** The four boxes. A draft only fills them: what was typed stays, and nothing is saved until you say. */
export function VisitNotes({ notes, onChange, drafts }: { notes: Notes; onChange: (next: Notes) => void; drafts: boolean }) {
  const [words, setWords] = useState(""), [note, setNote] = useState(""), [busy, start] = useTransition(), box = useId();
  const draft = () => start(async () => {
    try {
      const r = await draftVisit(words);
      setNote(r.ok ? "Read it over and fix anything before you save." : r.error);
      if (r.ok) onChange(Object.fromEntries(NOTE_KEYS.map((k) => [k, [notes[k], r.draft[k]].filter(Boolean).join("\n")])) as Notes);
    } catch {
      setNote("No signal. Type the notes yourself.");
    }
  });
  return (
    <div className="grid gap-3">
      {drafts && (
        <div className="grid gap-2 rounded-[14px] border border-line bg-side p-3">
          <div className="field grid gap-1"><label htmlFor={`${box}-words`}>A few words about the visit</label><textarea id={`${box}-words`} rows={2} maxLength={NOTES_MAX} value={words} onChange={(e) => setWords(e.target.value)} className="input" /></div>
          <Button size="sm" icon="sparkles" onClick={draft} disabled={busy} className="justify-self-start">{busy ? "Writing…" : "Write me a draft"}</Button>
          <p role="status" className="text-muted empty:hidden">{note}</p>
        </div>
      )}
      {NOTE_KEYS.map((k) => (
        <div key={k} className="field grid gap-1"><label htmlFor={`${box}-${k}`}>{NOTE_LABELS[k]}</label><textarea id={`${box}-${k}`} name={k} rows={3} maxLength={NOTES_MAX} value={notes[k]} onChange={(e) => onChange({ ...notes, [k]: e.target.value })} className="input" /></div>
      ))}
    </div>
  );
}
