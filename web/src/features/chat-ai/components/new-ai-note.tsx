"use client";
import { useId, useState, useTransition, type FormEvent } from "react";
import { useT } from "@core/i18n/client";
import { Button } from "@core/ui/button";
import { saveAiNote } from "../actions/save-ai-note";
import { NOTE_MAX, type NoteState } from "../domain/ai-notes";

// One box to tell the AI something once.
export function NewAiNote() {
  const t = useT();
  const id = useId();
  const [text, setText] = useState("");
  const [error, setError] = useState<NoteState["error"]>();
  const [busy, start] = useTransition();
  const save = (e: FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r: NoteState = await saveAiNote(null, text).catch(() => ({ error: "failed" as const }));
      setError(r.error);
      if (r.ok) setText("");
    });
  };
  return (
    <form onSubmit={save} className="grid gap-2">
      <div className="field">
        <label htmlFor={id}>{t("memory.add")}</label>
        <textarea id={id} className="input" rows={2} maxLength={NOTE_MAX} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("memory.example")} required />
      </div>
      {error && <p role="alert" className="error-box">{t(error === "full" ? "memory.full" : "memory.failed")}</p>}
      <Button type="submit" variant="primary" disabled={busy || !text.trim()} className="justify-self-start">{t("memory.save")}</Button>
    </form>
  );
}
