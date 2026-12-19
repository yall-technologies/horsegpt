"use client";
import { useEffect, useMemo, useRef } from "react";
import { useOfflineCopy } from "./use-offline-copy";
import { sendWatch, watchFlushOnOnline } from "./watch-queue";

type Edit = { id: string; url: string | null; trim_start: number; trim_end: number | null; speed: number; overlay_text: string | null; captions_vtt: string | null; sound: string | null; label: string };

// Plays a video with its edit applied: starts at the trim, stops at the trim end, at its speed, with captions,
// overlay text and its sound. One watch event per play (seconds watched, finished or not). A copy saved on this phone
// plays first (no signal, no data used); plays with no signal wait on the phone and go out when it returns.
export function VideoPlayer({ v, member }: { v: Edit; member?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const sent = useRef(false);
  const captions = useMemo(() => (v.captions_vtt ? URL.createObjectURL(new Blob([v.captions_vtt], { type: "text/vtt" })) : null), [v.captions_vtt]);
  useEffect(() => () => { if (captions) URL.revokeObjectURL(captions); }, [captions]);
  useEffect(() => watchFlushOnOnline(), []);
  const saved = useOfflineCopy(member, v.id);
  const src = saved ?? v.url;
  const report = (finished: boolean) => {
    const el = ref.current;
    if (!el || sent.current) return;
    sent.current = true;
    void sendWatch({ id: v.id, seconds: Math.max(0, el.currentTime - v.trim_start), finished });
  };
  return (
    <div className="relative">
      {src ? (
        <video ref={ref} src={src} controls playsInline preload="metadata" className="w-full rounded-[16px] bg-ink" aria-label={v.label}
          onLoadedMetadata={(e) => { e.currentTarget.currentTime = v.trim_start; e.currentTarget.playbackRate = v.speed; }}
          onPlay={() => { sent.current = false; void audio.current?.play(); }}
          onPause={() => { audio.current?.pause(); report(false); }}
          onEnded={() => report(true)}
          onTimeUpdate={(e) => { if (v.trim_end !== null && e.currentTarget.currentTime >= v.trim_end) { e.currentTarget.pause(); report(true); } }}>
          {captions && <track kind="captions" src={captions} srcLang="en" label="Captions" default />}
        </video>
      ) : <p className="text-muted">This video&rsquo;s file isn&rsquo;t available. With no signal, only videos saved for offline play.</p>}
      {v.overlay_text && <p className="pointer-events-none absolute inset-x-3 top-3 rounded-[10px] bg-ink/70 px-3 py-2 text-center font-semibold text-white">{v.overlay_text}</p>}
      {v.sound && <audio ref={audio} src={v.sound} preload="none" loop />}
    </div>
  );
}
