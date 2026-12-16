"use client";
import { useEffect, useId, useRef, useState } from "react";
import { cx } from "@/components/ui";
import { formatSeconds } from "@/lib/learn-core";
import { LearnIcon } from "./icons";

// Arena-sized audio player: one huge Play / Pause button you can hit with a glove on, plus Back 10 seconds and Start over.
export function BigPlayer({ src, title, onFirstPlay, compact = false }: { src: string; title: string; onFirstPlay?: () => void; compact?: boolean }) {
  const ref = useRef<HTMLAudioElement>(null);
  const id = useId();
  const played = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const a = ref.current;
    if (!a) return;
    const onTime = () => setTime(a.currentTime);
    const onMeta = () => setLength(Number.isFinite(a.duration) ? a.duration : 0);
    const onPlay = () => { setPlaying(true); if (!played.current) { played.current = true; onFirstPlay?.(); } };
    const onPause = () => setPlaying(false);
    const onError = () => setFailed(true);
    a.addEventListener("timeupdate", onTime); a.addEventListener("loadedmetadata", onMeta); a.addEventListener("durationchange", onMeta);
    a.addEventListener("play", onPlay); a.addEventListener("pause", onPause); a.addEventListener("ended", onPause); a.addEventListener("error", onError);
    return () => {
      a.removeEventListener("timeupdate", onTime); a.removeEventListener("loadedmetadata", onMeta); a.removeEventListener("durationchange", onMeta);
      a.removeEventListener("play", onPlay); a.removeEventListener("pause", onPause); a.removeEventListener("ended", onPause); a.removeEventListener("error", onError);
    };
  }, [onFirstPlay]);

  const toggle = () => { const a = ref.current; if (!a) return; if (a.paused) void a.play().catch(() => setFailed(true)); else a.pause(); };
  const jump = (to: number) => { const a = ref.current; if (a) a.currentTime = Math.max(0, Math.min(to, length || to)); };

  if (failed) return <p role="alert" className="error-box">This recording can&rsquo;t be played right now. Check your signal and reload the page.</p>;
  return (
    <div className={cx("grid gap-3 rounded-[16px] border border-line bg-side", compact ? "p-3" : "p-4 md:p-5")}>
      <audio ref={ref} src={src} preload="metadata" aria-describedby={`${id}-t`} />
      <div className="flex items-center gap-4">
        <button type="button" onClick={toggle} aria-label={`${playing ? "Pause" : "Play"} ${title}`}
          className={cx("grid shrink-0 place-items-center rounded-full bg-teal text-white hover:bg-teal-dark", compact ? "h-16 w-16" : "h-24 w-24")}>
          <LearnIcon name={playing ? "pause" : "play"} size={compact ? 30 : 44} />
        </button>
        <div className="min-w-0 flex-1">
          <p id={`${id}-t`} className="font-semibold long-text">{title}</p>
          <p className="text-[15px] text-muted tabular-nums" aria-live="off">{formatSeconds(time)} / {length ? formatSeconds(length) : "–:––"}</p>
        </div>
      </div>
      <label className="sr-only" htmlFor={`${id}-seek`}>Position in {title}</label>
      <input id={`${id}-seek`} type="range" min={0} max={Math.max(1, Math.round(length))} step={1} value={Math.round(time)}
        onChange={(e) => jump(Number(e.target.value))} className="h-11 w-full accent-[var(--color-teal)]" />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => jump(time - 10)} className="inline-flex min-h-12 items-center gap-2 rounded-[12px] border-[1.5px] border-line bg-card px-4 font-semibold hover:bg-soft">
          <LearnIcon name="back10" />Back 10 seconds
        </button>
        <button type="button" onClick={() => jump(0)} className="inline-flex min-h-12 items-center gap-2 rounded-[12px] border-[1.5px] border-line bg-card px-4 font-semibold hover:bg-soft">
          <LearnIcon name="restart" />Start over
        </button>
      </div>
    </div>
  );
}
