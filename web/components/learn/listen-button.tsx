"use client";
import { Button, cx } from "@/components/ui";
import { LearnIcon } from "./icons";
import { useSpeech } from "./speech";

// "Listen" reads the text aloud with the browser's own voice. Pause, keep going, or stop.
export function ListenButton({ text, label = "Listen", what = "this", size = "md", className }:
  { text: string; label?: string; what?: string; size?: "md" | "sm"; className?: string }) {
  const s = useSpeech();
  if (!s.supported) return null; // no read-aloud voice in this browser (or not loaded yet): show nothing rather than a dead button
  return (
    <div className={cx("flex flex-wrap items-center gap-2", className)}>
      {s.state === "idle" && (
        <Button size={size} onClick={() => s.speak(text)} aria-label={`${label}: read ${what} aloud`}>
          <LearnIcon name="speaker" />{label}
        </Button>
      )}
      {s.state === "speaking" && (
        <Button size={size} onClick={s.pause} aria-label={`Pause reading ${what}`}><LearnIcon name="pause" />Pause</Button>
      )}
      {s.state === "paused" && (
        <Button size={size} variant="primary" onClick={s.resume} aria-label={`Keep reading ${what}`}><LearnIcon name="play" />Keep going</Button>
      )}
      {s.state !== "idle" && (
        <Button size={size} variant="ghost" icon="stop" onClick={s.stop} aria-label={`Stop reading ${what}`}>Stop</Button>
      )}
      <span className="sr-only" aria-live="polite">{s.state === "speaking" ? "Reading aloud" : s.state === "paused" ? "Paused" : ""}</span>
    </div>
  );
}
