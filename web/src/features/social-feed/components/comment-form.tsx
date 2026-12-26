"use client";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { buttonClass } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { writeComment, type CommentState } from "../actions/write-comment";
import { postHome } from "../domain/post-home";
import { sendPostFile } from "../domain/post-files-send";
import { RecordButton } from "./record-button";

const PHOTOS = "image/jpeg,image/png,image/webp";
const VOICE_MOST = 120, VOICE_MB = 20;

/** Writes a comment or, with a parent, a reply. The words stay when sending fails, so trying again is one tap. */
export function CommentForm({ postId, max, parent, quote }: { postId: string; max: number; parent?: { id: string; name: string }; quote?: string }) {
  const [said, run, busy] = useActionState<CommentState, FormData>(writeComment, {});
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  const label = parent ? `Reply to ${parent.name}` : "Write a comment";
  const [voice, setVoice] = useState<{ path: string; from: CommentState } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const held = voice && !(said.done && voice.from !== said) ? voice.path : null; // a sent voice note isn't sent twice
  useEffect(() => { if (said.done) form.current?.reset(); }, [said]);
  const keep = (blob: Blob, name: string) => postHome({}).then((home) => sendPostFile(`${home}/c-${postId}`, blob, name, VOICE_MB)).then((path) => { setVoice({ path, from: said }); setProblem(null); }, (e: unknown) => setProblem(e instanceof Error ? e.message : null));
  return (
    <form ref={form} action={run} className="grid gap-2">
      <input type="hidden" name="post" value={postId} />
      {parent && <input type="hidden" name="parent" value={parent.id} />}
      {held && <input type="hidden" name="voice" value={held} />}
      <label htmlFor={id} className="sr-only">{label}</label>
      {said.error && <p role="alert" className="error-box">{said.error}</p>}
      <div className="flex items-end gap-2">
        <textarea id={id} name="body" rows={2} maxLength={max} required={!held} placeholder={label} defaultValue={said.text ?? quote ?? ""} key={said.text ?? "fresh"}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) form.current?.requestSubmit(); }}
          className="input min-h-14 min-w-0 flex-1 resize-y py-3 text-[16.5px]" />
        <button type="submit" disabled={busy} className={buttonClass("primary", "md", "shrink-0")}><Icon name="send" size={20} />{busy ? "Sending…" : "Send"}</button>
      </div>
      {held ? <p role="status" className="flex items-center gap-2 font-semibold"><Icon name="mic" size={18} />Voice note added. Tap Send.<button type="button" onClick={() => setVoice(null)} className={buttonClass("ghost", "sm")}>Take it off</button></p>
        : <RecordButton label="Say it instead" most={VOICE_MOST} onDone={(r) => void keep(r.blob, r.name)} />}
      {problem && <p role="alert" className="error-box">{problem}</p>}
      <div className="field">
        <label htmlFor={`${id}-photo`} className="text-[14.5px]">Add a photo (optional)</label>
        <input id={`${id}-photo`} name="photo" type="file" accept={PHOTOS} className="min-h-12 max-w-full text-[15px]" />
      </div>
    </form>
  );
}
