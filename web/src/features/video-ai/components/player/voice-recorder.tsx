"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@core/ui/button";

const LOOKS_PER_SECOND = 4;

const MS = 1000;
const TYPES = [{ type: "audio/mp4", ext: "m4a" }, { type: "audio/webm", ext: "webm" }];
export type VoiceNote = { blob: Blob; url: string; ms: number; ext: string };

/** Records a short voice note. The microphone is asked for only on a tap and let go as soon as it stops. */
export function VoiceRecorder({ seconds, note, onNote }: { seconds: number; note: VoiceNote | null; onNote: (n: VoiceNote | null) => void }) {
  const [state, setState] = useState<"idle" | "asking" | "recording">("idle");
  const [passed, setPassed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const live = useRef<{ rec: MediaRecorder | null; stream: MediaStream | null; timer: number; alive: boolean }>({ rec: null, stream: null, timer: 0, alive: true });

  const release = () => {
    window.clearInterval(live.current.timer);
    live.current.stream?.getTracks().forEach((t) => t.stop());
    live.current.stream = null;
  };
  const stop = () => { if (live.current.rec?.state === "recording") live.current.rec.stop(); };

  useEffect(() => {
    const now = live.current;
    now.alive = true;
    return () => {
      now.alive = false;
      if (now.rec?.state === "recording") now.rec.stop();
      window.clearInterval(now.timer);
      now.stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function start() {
    setError(null);
    const kind = typeof MediaRecorder === "undefined" ? undefined : TYPES.find((t) => MediaRecorder.isTypeSupported(t.type));
    if (!kind || !navigator.mediaDevices?.getUserMedia) { setError("This browser can't record a voice note. Type your comment instead."); return; }
    setState("asking");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!live.current.alive) { stream.getTracks().forEach((t) => t.stop()); return; }
      live.current.stream = stream;
      const rec = new MediaRecorder(stream, { mimeType: kind.type });
      const parts: Blob[] = [];
      const began = performance.now();
      rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      rec.onstop = () => {
        release();
        if (!live.current.alive) return;
        setState("idle");
        const blob = new Blob(parts, { type: kind.type });
        if (!blob.size) { setError("Nothing was recorded. Try again."); return; }
        onNote({ blob, url: URL.createObjectURL(blob), ms: Math.min(seconds * MS, Math.round(performance.now() - began)), ext: kind.ext });
      };
      live.current.rec = rec;
      rec.start();
      setPassed(0);
      setState("recording");
      live.current.timer = window.setInterval(() => {
        const gone = performance.now() - began;
        setPassed(Math.min(seconds, Math.floor(gone / MS)));
        if (gone >= seconds * MS) stop();
      }, MS / LOOKS_PER_SECOND);
    } catch {
      release();
      setState("idle");
      setError("The microphone didn't start. Allow it in your browser's settings, or type your comment.");
    }
  }

  return (
    <div className="grid gap-2">
      {note ? (
        <div className="grid gap-2">
          <audio controls src={note.url} className="w-full" aria-label="Your voice note" />
          <div><Button size="sm" variant="ghost" icon="trash" onClick={() => onNote(null)}>Throw away this voice note</Button></div>
        </div>
      ) : state === "recording" ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="danger" icon="stop" onClick={stop}>Stop recording</Button>
          <span className="text-[15px] tabular-nums">{passed} of {seconds} seconds</span>
          <span role="status" className="sr-only">Recording</span>
        </div>
      ) : (
        <div><Button size="sm" icon="mic" onClick={() => void start()} disabled={state === "asking"}>{state === "asking" ? "Waiting for the microphone…" : `Record a voice note (up to ${seconds} seconds)`}</Button></div>
      )}
      {error && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">{error}</p>}
    </div>
  );
}
