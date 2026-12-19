"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon, buttonClass, cx } from "@core/ui";
import { supabaseBrowser } from "@core/supabase/client";
import { sendAttachmentsAction } from "../actions/send-attachments-action";
import { BYTES_PER_MB, kindOfFile, type Attachment } from "../domain/attachment";
import { useRecorder } from "./use-recorder";

// Add photo or file, or record a voice message (M12). Files go to the conversation's folder first, then one send with
// a phone-made id, so Retry never doubles. Limits come from the admin panel.
const EXT: Record<string, string> = { "audio/webm": "webm", "audio/mp4": "m4a", "audio/ogg": "ogg" };

export function AttachBar({ threadId, voiceSeconds, fileMb }: { threadId: string; voiceSeconds: number; fileMb: number }) {
  const router = useRouter();
  const pick = useRef<HTMLInputElement>(null);
  const clientId = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const voice = useRecorder(voiceSeconds);

  async function upload(blob: Blob, name: string, kind: Attachment["kind"], seconds?: number): Promise<Attachment | string> {
    if (blob.size > fileMb * BYTES_PER_MB) return `Files can be up to ${fileMb} MB.`;
    const sb = supabaseBrowser();
    const { data } = await sb.auth.getUser();
    if (!data.user) return "Sign in again, then try.";
    const path = `${threadId}/${data.user.id}/${crypto.randomUUID()}-${name.replace(/[^\w.-]/g, "_")}`;
    const up = await sb.storage.from("dm-media").upload(path, blob, { contentType: blob.type || undefined });
    if (up.error) return "The file didn't upload. Check your signal and try again.";
    return { kind, path, name, ...(seconds ? { seconds } : {}) };
  }

  async function send(files: Attachment[], transcript: string | null) {
    clientId.current ??= crypto.randomUUID();
    const r = await sendAttachmentsAction({ thread: threadId, body: "", files, transcript, clientId: clientId.current });
    if (r.error) { setError(r.error); return false; }
    clientId.current = null;
    router.refresh();
    return true;
  }

  async function onFiles(list: FileList | null) {
    if (!list?.length || busy) return;
    setBusy(true); setError(null);
    const done: Attachment[] = [];
    for (const f of Array.from(list)) {
      const a = await upload(f, f.name, kindOfFile(f.type));
      if (typeof a === "string") { setError(a); setBusy(false); return; }
      done.push(a);
    }
    await send(done, null);
    if (pick.current) pick.current.value = "";
    setBusy(false);
  }

  async function sendVoice() {
    if (!voice.clip || busy) return;
    setBusy(true); setError(null);
    const a = await upload(voice.clip.blob, `voice.${EXT[voice.clip.type] ?? "webm"}`, "voice", voice.clip.seconds);
    if (typeof a === "string") setError(a);
    else if (await send([a], voice.clip.transcript || null)) voice.clear();
    setBusy(false);
  }

  const small = buttonClass("secondary", "md", "min-h-12");
  return (
    <div className="grid gap-2">
      {(error ?? voice.error) && <p role="alert" className="error-box">{error ?? voice.error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <input ref={pick} type="file" multiple accept="image/*,video/*,application/pdf" className="sr-only" id={`pick-${threadId}`}
          onChange={(e) => void onFiles(e.target.files)} />
        <label htmlFor={`pick-${threadId}`} className={cx(small, busy && "pointer-events-none opacity-60")}><Icon name="image" size={18} />Photo or file</label>
        {voice.recording ? (
          <button type="button" onClick={voice.stop} className={buttonClass("primary", "md", "min-h-12")}>
            <Icon name="stop" size={18} />Stop <span className="num">{voice.seconds}s</span>
          </button>
        ) : (
          <button type="button" onClick={() => void voice.start()} disabled={busy} className={small}><Icon name="mic" size={18} />Voice message</button>
        )}
        {voice.clip && !voice.recording && (
          <>
            <button type="button" onClick={() => void sendVoice()} disabled={busy} className={buttonClass("primary", "md", "min-h-12")}>
              <Icon name="send" size={18} />{busy ? "Sending…" : `Send voice (${voice.clip.seconds}s)`}
            </button>
            <button type="button" onClick={voice.clear} disabled={busy} className={small}>Discard</button>
          </>
        )}
        {busy && !voice.clip && <span role="status" className="text-[14px] text-muted">Uploading…</span>}
      </div>
      {voice.clip?.transcript && !voice.recording && <p className="text-[15px] text-muted">&ldquo;{voice.clip.transcript}&rdquo;</p>}
    </div>
  );
}
