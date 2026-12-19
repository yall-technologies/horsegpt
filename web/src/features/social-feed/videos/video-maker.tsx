"use client";
import { useActionState, useState } from "react";
import { supabaseBrowser } from "@core/supabase/client";
import { Button } from "@core/ui";
import { CAP_FILE_NAME, MB } from "../config/caps";
import { saveVideoAction, type VideoState } from "./video-actions";
import type { Track } from "./video-data";

const SPEEDS = ["0.25", "0.5", "1", "1.5", "2"];
const field = "grid gap-1 text-[14.5px]";

// Upload a video from the phone, then edit: trim, speed, text on top, captions, a sound. The file itself never changes.
export function VideoMaker({ userId, maxMb, editor, sounds, remixOf }: { userId: string; maxMb: number; editor: boolean; sounds: Track[]; remixOf: string | null }) {
  const [s, action, pending] = useActionState<VideoState, FormData>(saveVideoAction, {});
  const [file, setFile] = useState<{ path: string; secs: number; shape: string } | null>(null);
  const [msg, setMsg] = useState("");
  async function pick(f: File) {
    if (!f.type.startsWith("video/")) return setMsg("Pick a video file.");
    if (f.size > maxMb * MB) return setMsg(`Videos can be up to ${maxMb} MB.`);
    const meta = await new Promise<{ secs: number; shape: string }>((done) => {
      const el = document.createElement("video");
      el.preload = "metadata";
      el.onloadedmetadata = () => done({ secs: el.duration, shape: el.videoWidth > el.videoHeight ? "landscape" : el.videoWidth === el.videoHeight ? "square" : "portrait" });
      el.onerror = () => done({ secs: 0, shape: "portrait" });
      el.src = URL.createObjectURL(f);
    });
    setMsg("Uploading…");
    const path = `${userId}/videos/${crypto.randomUUID()}-${f.name.replace(/[^\w.-]+/g, "_").slice(-CAP_FILE_NAME)}`;
    const { error } = await supabaseBrowser().storage.from("post-media").upload(path, f, { contentType: f.type });
    if (error) return setMsg("It didn't upload. Check your signal and try again.");
    setFile({ path, secs: meta.secs, shape: meta.shape });
    setMsg(`Ready: ${Math.round(meta.secs)} seconds.`);
  }
  return (
    <form action={action} className="grid gap-4" aria-label="New video">
      <input type="hidden" name="media_path" value={file?.path ?? ""} />
      <input type="hidden" name="duration_seconds" value={file?.secs ?? 0} />
      <input type="hidden" name="orientation" value={file?.shape ?? "portrait"} />
      {remixOf && <input type="hidden" name="remix_of" value={remixOf} />}
      <label className={field}><span className="font-semibold">Video</span>
        <input type="file" accept="video/*" capture="environment" className="min-h-12" onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} /></label>
      <p aria-live="polite" className="text-[14.5px] text-muted empty:hidden">{msg}</p>
      <label className={field}><span className="font-semibold">Title (optional)</span><input name="title" maxLength={160} className="input" /></label>
      {editor && (
        <fieldset className="grid gap-3 rounded-[16px] border border-line p-4">
          <legend className="px-1 font-semibold">Edit</legend>
          <div className="grid grid-cols-2 gap-3">
            <label className={field}><span>Start at (seconds)</span><input name="trim_start" type="number" min={0} step="0.1" defaultValue={0} inputMode="decimal" className="input" /></label>
            <label className={field}><span>End at (seconds)</span><input name="trim_end" type="number" min={0} step="0.1" inputMode="decimal" className="input" /></label>
          </div>
          <label className={field}><span>Speed</span>
            <select name="speed" defaultValue="1" className="input">{SPEEDS.map((x) => <option key={x} value={x}>{x}×</option>)}</select></label>
          <label className={field}><span>Text on top</span><input name="overlay_text" maxLength={200} className="input" /></label>
          <label className={field}><span>Captions (WebVTT)</span><textarea name="captions_vtt" rows={4} maxLength={20000} className="input" placeholder={"WEBVTT\n\n00:00.000 --> 00:04.000\nFirst barrel"} /></label>
          {sounds.length > 0 && (
            <label className={field}><span>Sound</span>
              <select name="audio_track_id" defaultValue="" className="input"><option value="">No sound</option>{sounds.map((t) => <option key={t.id} value={t.id}>{t.title}{t.artist ? ` · ${t.artist}` : ""}</option>)}</select></label>
          )}
        </fieldset>
      )}
      <Button type="submit" variant="primary" disabled={pending || !file} className="justify-self-start">{pending ? "Posting…" : remixOf ? "Post remix" : "Post video"}</Button>
      {s.error && <p role="alert" className="text-[14.5px] text-error">{s.error}</p>}
    </form>
  );
}
