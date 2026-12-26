"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { Icon } from "@core/ui/icons";
import { sendSeen } from "../domain/send-seen";

const STILL_MS = 6000;

/** Marks a story as seen, moves on by itself after a photo, and lets the arrow keys turn the page. A phone set to less motion waits for a tap. */
export function StoryClock({ post, mine, next, back, still }: { post: string; mine: boolean; next: string; back: string | null; still: boolean }) {
  const router = useRouter();
  const calm = useBrowserValue(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, true);
  const [paused, setPaused] = useState(false);
  useEffect(() => { if (!mine) sendSeen({ posts: [post] }); }, [post, mine]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
      if (e.key === "ArrowRight") router.push(next); else if (e.key === "ArrowLeft" && back) router.push(back);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [router, next, back]);
  const running = still && !mine && !calm && !paused;
  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => router.push(next), STILL_MS);
    return () => clearTimeout(t);
  }, [running, router, next]);
  if (!still || mine || calm) return null;
  return <button type="button" onClick={() => setPaused((p) => !p)} className="inline-flex min-h-12 items-center gap-2 px-3 font-semibold"><Icon name={paused ? "play" : "pause"} size={18} />{paused ? "Play" : "Pause"}</button>;
}
