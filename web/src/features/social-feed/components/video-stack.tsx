"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ButtonLink } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { sendSeen } from "../domain/send-seen";

type Clip = { post: string; url: string; start: number; end?: number; speed: number; alt: string; by: string; body: string; comments: number };
const MOSTLY = 0.6;
const WATCHED_SECONDS = 2;
const SHORT = 140;

/** One video: plays while it is on the screen, stops when it leaves, and notes how long it was watched. */
const SECOND_MS = 1000;

function ClipCard({ clip, muted, onMuted, onEnd, loop }: { clip: Clip; muted: boolean; onMuted: (m: boolean) => void; onEnd: () => void; loop: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const ended = useRef(onEnd);
  useEffect(() => { ended.current = onEnd; });
  const calm = useBrowserValue(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, true);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    let from = 0, on = false;
    const note = () => {
      const seconds = on ? Math.round((performance.now() - from) / SECOND_MS) : 0;
      on = false;
      if (seconds >= WATCHED_SECONDS) sendSeen({ posts: [clip.post], seconds, watched: true, finished: v.ended });
    };
    const start = () => { if (!on) { on = true; from = performance.now(); } };
    const look = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { if (!calm) void v.play().catch(() => undefined); } else v.pause(); }, { threshold: MOSTLY });
    v.playbackRate = clip.speed;
    const stay = () => { if (clip.end && v.currentTime >= clip.end) { v.currentTime = clip.start; if (loop) return; v.pause(); ended.current(); } };
    v.addEventListener("timeupdate", stay);
    v.addEventListener("play", start); v.addEventListener("pause", note);
    look.observe(v);
    return () => { look.disconnect(); note(); v.removeEventListener("timeupdate", stay); v.removeEventListener("play", start); v.removeEventListener("pause", note); };
  }, [clip.post, clip.start, clip.end, clip.speed, loop, calm]);
  return (
    <article className="grid gap-2 overflow-hidden rounded-[16px] border border-line bg-card pb-3">
      <video ref={video} src={clip.start ? `${clip.url}#t=${clip.start}` : clip.url} controls playsInline muted={muted} loop={loop} preload="metadata" onEnded={onEnd} onVolumeChange={(e) => onMuted(e.currentTarget.muted)} aria-label={clip.alt} className="max-h-[75vh] w-full bg-ink object-contain" />
      <div className="flex flex-wrap items-center gap-2 px-4">
        <p className="min-w-0 flex-1 long-text"><strong>{clip.by}</strong> {clip.body.length > SHORT ? `${clip.body.slice(0, SHORT).trimEnd()}…` : clip.body}</p>
        <ButtonLink href={`/feed/${clip.post}`} size="sm" icon="chat">Open{clip.comments > 0 && <span className="num text-muted">{clip.comments}</span>}</ButtonLink>
      </div>
    </article>
  );
}

export function VideoStack({ clips, playNext, next }: { clips: Clip[]; playNext: boolean; next: string | null }) {
  const [muted, setMuted] = useState(true);
  const rows = useRef<(HTMLLIElement | null)[]>([]);
  return (
    <>
      {muted && <p className="flex items-center gap-2 text-[15px] text-muted"><Icon name="speaker" size={18} />Videos start without sound. Turn it on once and it stays on.</p>}
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-5">
        {clips.map((c, i) => (
          <li key={c.post} ref={(el) => { rows.current[i] = el; }}>
            <ClipCard clip={c} muted={muted} onMuted={setMuted} loop={!playNext} onEnd={() => { if (playNext) rows.current[i + 1]?.scrollIntoView({ behavior: "smooth", block: "center" }); }} />
          </li>
        ))}
      </ul>
      {next && <Link href={next} className="inline-flex min-h-12 items-center justify-center rounded-[12px] border-[1.5px] border-line font-semibold text-ink no-underline hover:bg-soft">Show older videos</Link>}
    </>
  );
}
