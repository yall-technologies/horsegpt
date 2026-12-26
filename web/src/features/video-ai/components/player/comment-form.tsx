"use client";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { FormNote } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { addCommentAction } from "../../actions/add-comment";
import type { Comment, Stroke } from "../../domain/drawing";
import type { FormResult } from "../../domain/form";
import { clock } from "../../domain/kinds";
import { uploadSmall } from "../upload-small";
import { VoiceRecorder, type VoiceNote } from "./voice-recorder";

type Props = { logId: string; atMs: number; strokes: Stroke[]; replyTo: Comment | null; voiceSeconds: number | null; onPause: () => void; onSent: () => void; onCancelReply: () => void };

/** A comment at the paused moment, or a reply, with a drawing or a voice note. */
export function CommentForm({ logId, atMs, strokes, replyTo, voiceSeconds, onPause, onSent, onCancelReply }: Props) {
  const id = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const uploaded = useRef<{ blob: Blob; path: string } | null>(null);
  const [body, setBody] = useState("");
  const [note, setNote] = useState<VoiceNote | null>(null);
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, fd) => {
    try {
      if (note) {
        if (uploaded.current?.blob !== note.blob) uploaded.current = { blob: note.blob, path: await uploadSmall(note.blob, "voice", note.ext) };
        fd.set("voice_path", uploaded.current.path);
        fd.set("voice_ms", String(note.ms));
      }
      const r = await addCommentAction(prev, fd);
      if (r?.ok) { setBody(""); setNote(null); onSent(); }
      return r;
    } catch (e) {
      return { ok: false, message: e instanceof Error && note ? e.message : "That didn't send. Check your signal and try again." };
    }
  }, null);

  useEffect(() => { if (!note) return; return () => URL.revokeObjectURL(note.url); }, [note]);
  useEffect(() => { if (replyTo) box.current?.focus(); }, [replyTo]);

  const at = replyTo ? replyTo.atMs : atMs;
  const drawn = replyTo ? [] : strokes;
  return (
    <form action={action} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <input type="hidden" name="log" value={logId} />
      <input type="hidden" name="at" value={at} />
      <input type="hidden" name="parent" value={replyTo?.id ?? ""} />
      <input type="hidden" name="drawing" value={drawn.length ? JSON.stringify({ strokes: drawn }) : ""} />
      <label htmlFor={`${id}-body`} className="font-semibold">
        {replyTo ? `Reply to ${replyTo.mine ? "your comment" : replyTo.authorName} at ${clock(at)}` : `Comment at ${clock(at)}${drawn.length ? " with your drawing" : ""}`}
      </label>
      <textarea ref={box} id={`${id}-body`} name="body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} required={!note} onFocus={onPause}
        className="input min-h-20 py-3 text-[16.5px] md:text-base" placeholder="For example: eyes up to the next barrel here" />
      {voiceSeconds !== null && <VoiceRecorder seconds={voiceSeconds} note={note} onNote={setNote} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" icon="send" disabled={pending}>{pending ? "Sending…" : replyTo ? "Send reply" : "Add comment"}</Button>
        {replyTo && <Button variant="ghost" onClick={onCancelReply}>Cancel the reply</Button>}
      </div>
      {result && !result.ok ? <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">{result.message}</p> : <FormNote result={result} />}
    </form>
  );
}
