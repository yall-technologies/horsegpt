"use client";
import { useId, useState, useTransition } from "react";
import { useT } from "@core/i18n/client";
import { Button, buttonClass } from "@core/ui/button";
import { ConfirmButton } from "@core/ui/confirm-button";
import { forgetAiNote } from "../actions/forget-ai-note";
import { saveAiNote } from "../actions/save-ai-note";
import { NOTE_MAX, type AiNote, type NoteState } from "../domain/ai-notes";

// One note: change its words, or take it back with a second tap.
export function AiNoteRow({ note }: { note: AiNote }) {
  const t = useT();
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();
  const run = (job: () => Promise<NoteState>) => start(async () => {
    const r = await job().catch((): NoteState => ({ error: "failed" }));
    setFailed(!r.ok);
    if (r.ok) setText(null);
  });
  return (
    <li className="grid gap-2 px-4 py-3">
      {text === null ? <p className="long-text">{note.body}</p> : (
        <div className="field">
          <label htmlFor={id} className="sr-only">{t("memory.change")}</label>
          <textarea id={id} className="input" rows={2} maxLength={NOTE_MAX} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
      )}
      {failed && <p role="alert" className="error-box">{t("memory.failed")}</p>}
      <div className="flex flex-wrap gap-2">
        {text === null ? (
          <>
            <Button size="sm" onClick={() => setText(note.body)}>{t("memory.change")}</Button>
            <form action={() => run(() => forgetAiNote(note.id))}>
              <ConfirmButton label={t("memory.forget")} confirmLabel={t("memory.forgetSure")} className={buttonClass("ghost", "sm")} />
            </form>
          </>
        ) : (
          <>
            <Button size="sm" variant="primary" disabled={busy || !text.trim()} onClick={() => run(() => saveAiNote(note.id, text))}>{t("memory.save")}</Button>
            <Button size="sm" variant="ghost" onClick={() => { setText(null); setFailed(false); }}>{t("memory.cancel")}</Button>
          </>
        )}
      </div>
    </li>
  );
}
