"use client";
import { useEffect, useState } from "react";
import type { TextField } from "./speakable";

export const MIC_SIZE = 44;
const NARROW = 140; // a box this small has no room for a microphone
const GAP = 2;
export type Spot = { left: number; top: number };

// Where the microphone sits: inside the right end of the box. It follows scrolling and makes room so it never covers words.
export function useSpotInField(field: TextField | null): Spot | null {
  const [spot, setSpot] = useState<Spot | null>(null);
  useEffect(() => {
    if (!field) return;
    const place = () => {
      const r = field.getBoundingClientRect();
      const fits = field.isConnected && r.width >= NARROW;
      const top = field instanceof HTMLTextAreaElement ? r.bottom - MIC_SIZE - GAP : r.top + (r.height - MIC_SIZE) / 2;
      setSpot(fits ? { left: r.right - MIC_SIZE - GAP, top } : null);
      if (fits) field.style.paddingRight = `${MIC_SIZE + GAP}px`;
    };
    const was = field.style.paddingRight;
    const size = new ResizeObserver(place);
    size.observe(field);
    window.addEventListener("scroll", place, { capture: true, passive: true });
    window.addEventListener("resize", place);
    return () => {
      size.disconnect();
      window.removeEventListener("scroll", place, { capture: true });
      window.removeEventListener("resize", place);
      field.style.paddingRight = was;
      setSpot(null);
    };
  }, [field]);
  return spot;
}
