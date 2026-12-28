"use client";
import { useId, useState } from "react";
import { Button } from "@core/ui/button";
import { draftMadeApp } from "../actions/made-draft";
import type { Block } from "../domain/blocks";
import { DESCRIBE_MAX, DESCRIBE_MIN } from "../domain/made-ai";
import type { HeadDraft } from "../domain/made-draft-model";
import { useAppCall } from "./use-app-call";

/** Say what you want; the AI puts a first draft together to look over and change. */
export function MadeDraftForm({ onDraft }: { onDraft: (head: HeadDraft, blocks: readonly Block[]) => void }) {
  const id = useId();
  const [words, setWords] = useState("");
  const { error, busy, run } = useAppCall();
  return (
    <form className="grid gap-3 rounded-[16px] border border-line bg-side p-4" onSubmit={(e) => { e.preventDefault(); run(() => draftMadeApp(words), (d) => onDraft(d.head, d.blocks)); }}>
      <div className="field">
        <label htmlFor={id}>Tell the AI what you want</label>
        <span id={`${id}-hint`} className="hint">Such as: keep track of who is feeding each night and what each horse gets</span>
        <textarea id={id} aria-describedby={`${id}-hint`} className="input" rows={3} required minLength={DESCRIBE_MIN} maxLength={DESCRIBE_MAX} value={words} onChange={(e) => setWords(e.target.value)} />
      </div>
      {error && <p role="alert" className="error-box">{error}</p>}
      <p className="text-[14px] text-muted">The AI can get things wrong. You look it over and change it before you save.</p>
      <Button type="submit" variant="primary" size="sm" className="justify-self-start" disabled={busy}>{busy ? "Putting it together" : "Make a first draft"}</Button>
    </form>
  );
}
