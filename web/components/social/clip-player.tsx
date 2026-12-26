"use client";
import { useEffect, useRef } from "react";
import type { Clip } from "@/lib/social-more";
import { cx } from "@core/ui/cx";

const APART = 0.3, CHAPTER = "inline-flex min-h-12 items-center rounded-full border border-line bg-card px-4 text-[15px] font-semibold text-ink hover:bg-soft";

/** Plays a video the way its poster set it: from one spot to another, at a speed, with words, chapters and other sound. */
export function ClipPlayer({ url, label, clip = {}, sound, className }: { url: string; label: string; clip?: Clip; sound?: string | null; className?: string }) {
  const video = useRef<HTMLVideoElement>(null), voice = useRef<HTMLAudioElement>(null);
  const { start = 0, end, speed = 1, words, chapters = [] } = clip;
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    v.playbackRate = speed;
    if (words?.length && !v.textTracks.length && typeof VTTCue !== "undefined") {
      const track = v.addTextTrack("captions", "Words", "en");
      words.forEach((w) => track.addCue(new VTTCue(w.from, w.to, w.text)));
      track.mode = "showing";
    }
  }, [speed, words]);
  // Attached sound follows the picture: it plays, stops and jumps with it.
  const follow = (play: boolean) => { const a = voice.current, v = video.current; if (!a || !v) return; a.currentTime = Math.max(0, v.currentTime - start); if (play) void a.play().catch(() => undefined); else a.pause(); };
  const onTime = () => {
    const v = video.current, a = voice.current;
    if (!v) return;
    if (end && v.currentTime >= end) { v.pause(); v.currentTime = start; }
    if (a && !a.paused && Math.abs(a.currentTime - (v.currentTime - start)) > APART) a.currentTime = Math.max(0, v.currentTime - start);
  };
  const onPlay = () => { const v = video.current; if (v && (v.currentTime < start || (end && v.currentTime >= end))) v.currentTime = start; follow(true); };
  return (
    <>
      <video ref={video} src={start ? `${url}#t=${start}` : url} controls playsInline preload="metadata" muted={clip.muted} onPlay={onPlay} onPause={() => follow(false)} onSeeked={() => follow(!video.current?.paused)} onTimeUpdate={onTime} aria-label={label} className={cx("w-full bg-ink object-contain", className)} />
      {sound && <audio ref={voice} src={sound} preload="metadata" />}
      {chapters.length > 0 && (
        <ul aria-label="Chapters" className="flex flex-wrap gap-2 p-2">{chapters.map((c) => <li key={`${c.at}-${c.label}`}><button type="button" className={CHAPTER} onClick={() => { const v = video.current; if (v) { v.currentTime = c.at; void v.play().catch(() => undefined); } }}>{c.label}</button></li>)}</ul>
      )}
    </>
  );
}
