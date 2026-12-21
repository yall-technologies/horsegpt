"use client";
import { useState } from "react";
import { Button } from "@core/ui";
import { WAVEFORM_BARS } from "../domain/lane5-limits";
import { bargeIn, enqueueClip, saveOfflineClip, type VoiceClip, type VoiceMode } from "../domain/voice-queue";

export function VoiceModeBar({ onTranscript }: { onTranscript: (text: string) => void }) {
  const [mode, setMode] = useState<VoiceMode>("push_to_talk");
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [queue, setQueue] = useState<VoiceClip[]>([]);
  const bars = Array.from({ length: WAVEFORM_BARS }, (_, i) => i);

  async function capture() {
    if (bargeIn(speaking, true)) setSpeaking(false);
    setListening(true);
    const clip = { id: String(Date.now()), bytes: 1, createdAt: Date.now() };
    setQueue((q) => enqueueClip(q, clip));
    await saveOfflineClip(clip).catch(() => undefined);
    onTranscript(mode === "hands_free" ? "Hands-free clip queued" : "Push-to-talk clip queued");
    setListening(false);
  }

  return (
    <div className="mb-2 rounded-[12px] border border-line bg-card p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" onClick={() => setMode("push_to_talk")}>Push to talk</Button>
        <Button type="button" size="sm" variant="secondary" onClick={() => setMode("hands_free")}>Hands-free</Button>
        <Button type="button" size="sm" variant="gold" onClick={() => { void capture(); }}>
          {listening ? "Listening" : "Talk"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setSpeaking((v) => !v)}>
          {speaking ? "Barge-in ready" : "AI speaking"}
        </Button>
      </div>
      <div aria-label="Voice waveform" className="mt-2 flex h-8 items-end gap-1">
        {bars.map((i) => (
          <span key={i} className="w-1 rounded-sm bg-teal" style={{ height: listening ? "80%" : "30%" }} />
        ))}
      </div>
      <p className="mt-1 text-[13px] text-muted">{mode === "hands_free" ? "Hands-free" : "Push-to-talk"} · queued {queue.length}</p>
    </div>
  );
}
