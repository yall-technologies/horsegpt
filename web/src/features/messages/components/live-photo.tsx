"use client";
import { useState } from "react";
import { Photo } from "@core/ui/photo";

// A live photo: the still, and its short clip after a tap on "Live" (tap again for the still).
export function LivePhoto({ still, motion, alt }: { still: string; motion: string; alt: string }) {
  const [playing, setPlaying] = useState(false);
  return (
    <div className="relative w-[280px] max-w-full">
      {playing
        ? <video src={motion} autoPlay muted playsInline loop className="h-auto w-full rounded-[12px]" aria-label={alt} />
        : <Photo src={still} alt={alt} className="h-auto w-full rounded-[12px]" />}
      <button type="button" aria-pressed={playing} onClick={() => setPlaying((p) => !p)}
        className="absolute left-2 top-2 min-h-11 rounded-full border border-line bg-card px-3 text-[13px] font-semibold">
        Live
      </button>
    </div>
  );
}
