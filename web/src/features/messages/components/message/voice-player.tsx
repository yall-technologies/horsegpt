"use client";
import { useRef, useState } from "react";
import { Icon } from "@core/ui";
import { ICON, NOTE_SPEEDS } from "../../config/ui";
import { secondsText } from "../../domain/chat-file";

/** Plays a voice message, faster if wanted. Works with gloves: one big button. */
export function VoicePlayer({ url, seconds }: { url: string; seconds: number }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [on, setOn] = useState(false);
  const [at, setAt] = useState(0);
  const [speed, setSpeed] = useState<number>(NOTE_SPEEDS[0]);
  const play = () => { const a = audio.current; if (!a) return; if (a.paused) void a.play().catch(() => setOn(false)); else a.pause(); };
  const faster = () => {
    const next = NOTE_SPEEDS[(NOTE_SPEEDS.findIndex((s) => s === speed) + 1) % NOTE_SPEEDS.length] ?? 1;
    setSpeed(next);
    if (audio.current) audio.current.playbackRate = next;
  };
  return (
    <div className="flex min-w-56 items-center gap-3">
      <audio ref={audio} src={url} preload="metadata" onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => { setOn(false); setAt(0); }} onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)} />
      <button type="button" onClick={play} aria-label={on ? "Pause voice message" : "Play voice message"} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-teal text-white hover:bg-teal-dark"><Icon name={on ? "pause" : "play"} size={ICON.big} /></button>
      <span className="grid flex-1 gap-1">
        <progress value={at} max={Math.max(seconds, 1)} aria-label="How much has played" className="h-1.5 w-full accent-[var(--color-teal)]" />
        <span className="text-[14px] text-muted tabular-nums">{secondsText(on || at ? at : seconds)}</span>
      </span>
      <button type="button" onClick={faster} aria-label={`Speed ${speed}x`} className="min-h-11 rounded-[10px] px-2 text-[14.5px] font-semibold tabular-nums hover:bg-soft">{speed}x</button>
    </div>
  );
}
