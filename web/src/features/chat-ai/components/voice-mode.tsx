"use client";
import { useRef, useState } from "react";
import { Button } from "@core/ui";
import { Icon } from "@core/ui/icons";
import { HOT_PATH_BUDGET_MS, WAVEFORM_BARS } from "../domain/lane5-limits";
import { bargeIn, enqueueClip, saveOfflineClip, type VoiceClip, type VoiceMode } from "../domain/voice-queue";

const MIC_ICON_SIZE = 16;

type Recognition = {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null; onerror: (() => void) | null;
  start: () => void; stop: () => void;
};

function speechCtor(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function stopPlayback(setSpeaking: (v: boolean) => void) {
  if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
  setSpeaking(false);
}

export function VoiceModeBar({ onTranscript, reply }: { onTranscript: (text: string) => void; reply?: string }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<VoiceMode>("push_to_talk");
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [queue, setQueue] = useState<VoiceClip[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const bars = Array.from({ length: WAVEFORM_BARS }, (_, i) => i);

  function playReply() {
    if (!reply || typeof window === "undefined" || !window.speechSynthesis) {
      setNote("Spoken replies are not available in this browser.");
      return;
    }
    stopPlayback(setSpeaking);
    const utter = new SpeechSynthesisUtterance(reply);
    utter.onstart = () => setSpeaking(true);
    utter.onend = () => setSpeaking(false);
    window.speechSynthesis.speak(utter);
  }

  async function capture() {
    if (bargeIn(speaking, true) || speaking) stopPlayback(setSpeaking);
    setListening(true);
    const Speech = speechCtor();
    if (Speech) {
      const rec = new Speech();
      rec.lang = "en-US";
      rec.interimResults = false;
      rec.continuous = mode === "hands_free";
      rec.onresult = (e) => {
        const said = e.results[0]?.[0]?.transcript?.trim();
        if (said) onTranscript(said);
      };
      rec.onerror = () => setNote("Speech capture failed. Type instead.");
      rec.onend = () => setListening(false);
      rec.start();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setNote("Voice capture is not available in this browser. Type the question instead.");
      setListening(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const media = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      media.ondataavailable = (ev) => { if (ev.data.size) chunks.push(ev.data); };
      media.onstop = () => {
        const blob = new Blob(chunks, { type: media.mimeType || "audio/webm" });
        const reader = new FileReader();
        reader.onload = () => {
          const audio = typeof reader.result === "string" ? reader.result : "";
          const clip = { id: String(Date.now()), bytes: blob.size, createdAt: Date.now(), audio };
          setQueue((q) => enqueueClip(q, clip));
          void saveOfflineClip(clip);
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((t) => t.stop());
        setListening(false);
        if (!navigator.onLine) setNote("Offline: the clip is queued on this device.");
        else setNote("Transcription is unavailable in this browser. Type the question instead.");
      };
      recorder.current = media;
      media.start();
      window.setTimeout(() => { if (media.state === "recording") media.stop(); }, WAVEFORM_BARS * HOT_PATH_BUDGET_MS);
    } catch {
      setNote("Microphone permission is needed for voice mode.");
      setListening(false);
    }
  }

  if (!open) {
    return (
      <div className="mb-1.5 flex items-center">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={false}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1.5 text-[13px] font-medium text-ink hover:bg-soft"
        >
          <Icon name="mic" size={MIC_ICON_SIZE} />
          <span>Voice mode</span>
        </button>
      </div>
    );
  }

  return (
    <div className="mb-2 rounded-[12px] border border-line bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" onClick={() => setMode("push_to_talk")}>Push to talk</Button>
          <Button type="button" size="sm" variant="secondary" onClick={() => setMode("hands_free")}>Hands-free</Button>
          <Button type="button" size="sm" variant="gold" onClick={() => { void capture(); }}>
            {listening ? "Listening" : "Talk"}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => { if (speaking) stopPlayback(setSpeaking); else playReply(); }}>
            {speaking ? "Stop speaking" : "Play reply"}
          </Button>
        </div>
        <Button type="button" size="sm" variant="ghost" aria-label="Collapse voice mode" onClick={() => setOpen(false)}>
          <Icon name="close" size={MIC_ICON_SIZE} />
        </Button>
      </div>
      <div role="img" aria-label="Voice waveform" className="mt-2 flex h-8 items-end gap-1">
        {bars.map((i) => (
          <span key={i} className="w-1 rounded-sm bg-teal" style={{ height: listening ? "80%" : "30%" }} />
        ))}
      </div>
      <p className="mt-1 text-[13px] text-muted">{mode === "hands_free" ? "Hands-free" : "Push-to-talk"} · queued {queue.length}</p>
      {note && <p role="status" className="mt-1 text-[13px] text-muted">{note}</p>}
    </div>
  );
}
