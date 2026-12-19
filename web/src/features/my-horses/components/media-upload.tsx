"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@core/supabase/client";
import { mediaAction } from "../actions/media-action";
import { ID_SUFFIX_CHARS } from "../domain/text-limits";
import { mbToBytes } from "../domain/bytes";
import { shrink } from "./shrink-photo";

type Waiting = { file: File; kind: "photo" | "video"; seconds: number | null };
const EXT_CHARS = 4;

const videoSeconds = (f: File) => new Promise<number | null>((ok) => {
  const v = document.createElement("video");
  v.preload = "metadata";
  v.onloadedmetadata = () => { ok(Number.isFinite(v.duration) ? Math.round(v.duration) : null); URL.revokeObjectURL(v.src); };
  v.onerror = () => ok(null);
  v.src = URL.createObjectURL(f);
});

// Add photo or video (S23). Photos are shrunk first. With no signal the file waits on the phone ("Waiting to send")
// and goes when the signal is back; a failed send keeps the file and offers Retry.
export function MediaUpload({ horse, photoMb, videoMb }: { horse: string; photoMb: number; videoMb: number }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [waiting, setWaiting] = useState<Waiting[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function send(list: Waiting[]) {
    if (!list.length || !navigator.onLine) return;
    setBusy(true); setErr(null);
    const sb = supabaseBrowser();
    const { data } = await sb.auth.getUser();
    const left: Waiting[] = [];
    for (const w of list) {
      if (!data.user) { left.push(w); continue; }
      const ext = w.kind === "photo" ? "jpg" : (w.file.name.split(".").pop() ?? "mp4").toLowerCase().slice(0, EXT_CHARS);
      const path = `${data.user.id}/horses/${horse}-${crypto.randomUUID().slice(0, ID_SUFFIX_CHARS)}.${ext}`;
      const up = await sb.storage.from(w.kind === "photo" ? "photos" : "records").upload(path, w.file, { contentType: w.file.type || "image/jpeg", upsert: false });
      const res = up.error ? { error: "upload" } : await mediaAction({ tool: "add", horse, kind: w.kind, path, seconds: w.seconds });
      if (res.error) left.push(w);
    }
    setWaiting(left);
    setBusy(false);
    if (left.length) setErr(`${left.length === 1 ? "One file" : `${left.length} files`} didn't send. They're kept here; tap Retry.`);
    else router.refresh();
  }

  useEffect(() => {
    const again = () => { void send(waiting); };
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  });

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    const next: Waiting[] = [];
    for (const f of files) {
      const video = f.type.startsWith("video/");
      const file = video ? f : await shrink(f);
      if (file.size > mbToBytes(video ? videoMb : photoMb)) { setErr(`${f.name} is over ${video ? videoMb : photoMb} MB. Pick a smaller one.`); continue; }
      next.push({ file, kind: video ? "video" : "photo", seconds: video ? await videoSeconds(f) : null });
    }
    const all = [...waiting, ...next];
    setWaiting(all);
    await send(all);
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary min-h-12" onClick={() => input.current?.click()} disabled={busy}>{busy ? "Sending…" : "Add photo or video"}</button>
        {waiting.length > 0 && !busy && <button type="button" className="btn btn-secondary min-h-12" onClick={() => void send(waiting)}>Retry</button>}
      </div>
      <input ref={input} type="file" multiple accept="image/*,video/mp4,video/quicktime" className="sr-only" onChange={pick} aria-label="Photo or video" tabIndex={-1} />
      {waiting.length > 0 && <p role="status" className="notice">{waiting.length} waiting to send{busy ? "" : ". They go when the signal is back."}</p>}
      {err && <p role="alert" className="error-box">{err}</p>}
    </div>
  );
}
