"use client";
import { useRef, useState } from "react";
import { cx } from "@core/ui";
import { SPEEDS, trimFragment } from "../domain/media";

// A voice message, video or round video note, playing only its kept part, with 1x / 1.5x / 2x when Admin has speed on.
export function MediaPlayer({ src, kind, startMs, endMs, speed, label }: {
  src: string; kind: "voice" | "video" | "video_note"; startMs?: number; endMs?: number; speed: boolean; label: string;
}) {
  const el = useRef<HTMLMediaElement | null>(null);
  const [rate, setRate] = useState<number>(1);
  const url = src + trimFragment(startMs, endMs);
  function pick(r: number) {
    setRate(r);
    if (el.current) el.current.playbackRate = r;
  }
  return (
    <div className="grid gap-1">
      {kind === "voice" ? (
        <audio ref={(n) => { el.current = n; }} src={url} controls preload="none" className="max-w-full" aria-label={label} />
      ) : (
        <video ref={(n) => { el.current = n; }} src={url} controls playsInline preload="metadata" aria-label={label}
          className={kind === "video_note" ? "h-[200px] w-[200px] rounded-full object-cover" : "max-w-full rounded-[12px]"} />
      )}
      {speed && (
        <div role="group" aria-label="Playback speed" className="flex gap-1">
          {SPEEDS.map((r) => (
            <button key={r} type="button" onClick={() => pick(r)} aria-pressed={rate === r}
              className={cx("min-h-11 min-w-11 rounded-full border border-line px-2 text-[13.5px] font-semibold", rate === r && "bg-teal text-white")}>
              {r}x
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
