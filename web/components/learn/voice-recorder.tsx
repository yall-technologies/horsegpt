"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Icon } from "@/components/ui";
import { sendVoiceNote } from "@/app/(app)/learn/actions";
import { FILE_KINDS, LIMITS, fileProblem, formatSeconds } from "@/lib/learn-core";
import { uploadLearnFile } from "./upload";

const MAX_SECONDS = 300; // short notes: up to 5 minutes

// A coach records a short voice note (or picks an audio file) and sends it to a rider by member number.
export function VoiceRecorder() {
  const id = useId();
  const router = useRouter();
  const [to, setTo] = useState("");
  const [title, setTitle] = useState("");
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [secs, setSecs] = useState(0);
  const [clip, setClip] = useState<{ blob: Blob; url: string; seconds: number; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});
  const chunks = useRef<Blob[]>([]);
  const started = useRef(0);

  useEffect(() => () => { if (clip) URL.revokeObjectURL(clip.url); }, [clip]);
  useEffect(() => {
    if (!rec) return;
    const t = setInterval(() => {
      const s = Math.round((Date.now() - started.current) / 1000);
      setSecs(s);
      if (s >= MAX_SECONDS && rec.state === "recording") rec.stop();
    }, 250);
    return () => clearInterval(t);
  }, [rec]);

  async function start() {
    setMsg({});
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setMsg({ error: "This browser can't record. Pick an audio file instead." });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ["audio/webm", "audio/mp4", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      chunks.current = [];
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks.current, { type: (r.mimeType || type || "audio/webm").split(";")[0] });
        const seconds = Math.max(1, Math.round((Date.now() - started.current) / 1000));
        const ext = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
        setClip({ blob, url: URL.createObjectURL(blob), seconds, name: `voice-note.${ext}` });
        setRec(null);
      };
      started.current = Date.now();
      setSecs(0);
      r.start(1000);
      setRec(r);
    } catch {
      setMsg({ error: "We couldn't use the microphone. Allow microphone access for HorseGPT, or pick an audio file instead." });
    }
  }

  function pick(f: File | null) {
    if (!f) return;
    const p = fileProblem("audio", f);
    if (p) { setMsg({ error: p }); return; }
    const url = URL.createObjectURL(f);
    const a = new Audio(url);
    a.onloadedmetadata = () => setClip({ blob: f, url, seconds: Number.isFinite(a.duration) ? Math.round(a.duration) : 60, name: f.name });
    a.onerror = () => setClip({ blob: f, url, seconds: 60, name: f.name });
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!clip || busy) return;
    if (clip.seconds > LIMITS.voiceSeconds) { setMsg({ error: "Keep voice notes under 10 minutes." }); return; }
    setBusy(true);
    setMsg({});
    const up = await uploadLearnFile(clip.blob, clip.name, "audio", "voice");
    if ("error" in up) { setMsg({ error: up.error }); setBusy(false); return; }
    const r = await sendVoiceNote({ memberNo: to, title, path: up.path, seconds: clip.seconds }).catch(() => ({ error: "The note didn't send. Try again." }));
    setBusy(false);
    if (r.error) { setMsg({ error: r.error }); return; }
    setMsg({ ok: "Sent. The rider can play it from Voice notes." });
    setClip(null);
    setTitle("");
    router.refresh();
  }

  return (
    <form onSubmit={send} className="grid gap-4" aria-busy={busy}>
      <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
        <div className="field">
          <label htmlFor={`${id}-to`}>Rider&rsquo;s member number</label>
          <input id={`${id}-to`} className="input" inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value)} required placeholder="For example 1024" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-ti`}>What it&rsquo;s about</label>
          <input id={`${id}-ti`} className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.voiceTitle} placeholder="For example: Sit deep before the first barrel" />
        </div>
      </div>
      <div className="grid gap-3 rounded-[16px] border border-line bg-side p-4">
        {rec ? (
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-2 font-semibold text-error" aria-live="polite"><span aria-hidden="true" className="h-3 w-3 animate-pulse rounded-full bg-error" />Recording {formatSeconds(secs)}</span>
            <Button variant="primary" icon="stop" onClick={() => rec.stop()} className="min-h-16 px-6">Stop</Button>
            <span className="text-[14.5px] text-muted">Stops by itself at {formatSeconds(MAX_SECONDS)}.</span>
          </div>
        ) : clip ? (
          <div className="grid gap-3">
            <p className="font-semibold">Your note ({formatSeconds(clip.seconds)})</p>
            <audio src={clip.url} controls className="w-full" aria-label="Listen back to your note" />
            <Button size="sm" icon="retry" onClick={() => setClip(null)} className="justify-self-start">Record again</Button>
          </div>
        ) : (
          <div className="grid gap-3 sm:flex sm:flex-wrap sm:items-center">
            <Button variant="primary" icon="mic" onClick={start} className="min-h-16 px-6">Record a voice note</Button>
            <label className="inline-flex min-h-12 cursor-pointer items-center gap-2 font-semibold text-teal underline underline-offset-[3px]">
              <Icon name="paperclip" size={18} />Or pick an audio file
              <input type="file" accept={FILE_KINDS.audio.types.join(",")} className="sr-only" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
            </label>
          </div>
        )}
      </div>
      {msg.error && <p role="alert" className="error-box">{msg.error}</p>}
      {msg.ok && <p role="status" className="notice">{msg.ok}</p>}
      <Button type="submit" variant="primary" icon="send" disabled={!clip || busy || !to.trim()} className="w-full sm:w-auto sm:justify-self-start">
        {busy ? "Sending…" : "Send to rider"}
      </Button>
    </form>
  );
}
