"use client";
import { useRef, useState } from "react";
import { clock } from "@/lib/vision/kinds";

import { need } from "@core/data/need";
export type Moment = { atMs: number | null; note: string; frameUrl: string | null; frame: number };

// The video with its AI observations under it. Tapping a time jumps the player there (paused), so you see
// exactly what the note is about. Without a playable video, the still the AI looked at is shown instead.
export function MomentPlayer({ videoUrl, moments, label }: { videoUrl: string | null; moments: Moment[]; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [current, setCurrent] = useState<number | null>(null);

  function jump(m: Moment, i: number) {
    setCurrent(i);
    const v = ref.current;
    if (v && m.atMs !== null) {
      v.pause();
      v.currentTime = m.atMs / 1000;
      v.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

  const still = current !== null && !videoUrl ? moments[current]?.frameUrl : null;
  return (
    <div className="grid gap-3">
      {videoUrl ? (
        <video ref={ref} src={videoUrl} controls playsInline preload="metadata" className="max-h-[55vh] w-full rounded-[14px] bg-black" aria-label={label} />
      ) : still ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={still} alt={`Frame ${need(moments[current!], "moments[current!]").frame}`} className="max-h-[55vh] w-full rounded-[14px] bg-black object-contain" />
      ) : null}
      {moments.length > 0 && (
        <ol className="grid gap-2">
          {moments.map((m, i) => (
            <li key={i}>
              <button type="button" onClick={() => jump(m, i)} aria-current={current === i ? "true" : undefined}
                className={`flex min-h-12 w-full items-start gap-3 rounded-[12px] border px-3 py-2 text-left ${current === i ? "border-teal bg-teal-soft" : "border-line bg-card hover:bg-soft"}`}>
                {m.frameUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.frameUrl} alt="" className="h-12 w-16 shrink-0 rounded-[8px] object-cover" />
                )}
                <span className="grid gap-0.5">
                  <span className="text-[14px] font-semibold text-teal-dark">{m.atMs !== null ? `Jump to ${clock(m.atMs)}` : `Picture ${m.frame}`}</span>
                  <span>{m.note}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
