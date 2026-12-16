"use client";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/icons";
import { SPEEDS, speechChunks } from "@/lib/learn/speech";
import { useCanSpeak } from "./use-can-speak";

// "Listen": reads text aloud with the phone's or computer's own voice (browser speech, free, nothing sent to us).
// Play / pause / stop and speed. Give it the text, or the id of the element to read.
export function ListenButton({ text, targetId, compact, label = "Listen", className }: {
  text?: string; targetId?: string; compact?: boolean; label?: string; className?: string;
}) {
  const supported = useCanSpeak();
  const [status, setStatus] = useState<"idle" | "playing" | "paused">("idle");
  const [speed, setSpeed] = useState(1);
  const chunks = useRef<string[]>([]);
  const at = useRef(0);
  const runId = useRef(0);

  useEffect(() => {
    return () => { if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel(); };
  }, []);

  function speakFrom(i: number, rate: number) {
    const synth = window.speechSynthesis;
    const run = ++runId.current;
    synth.cancel();
    at.current = i;
    const next = () => {
      if (run !== runId.current) return;
      if (at.current >= chunks.current.length) { setStatus("idle"); at.current = 0; return; }
      const u = new SpeechSynthesisUtterance(chunks.current[at.current]);
      u.rate = rate;
      u.lang = document.documentElement.lang || "en-US";
      u.onend = () => { if (run !== runId.current) return; at.current += 1; next(); };
      u.onerror = () => { if (run === runId.current) setStatus("idle"); };
      synth.speak(u);
    };
    setStatus("playing");
    next();
  }

  function play() {
    const synth = window.speechSynthesis;
    if (status === "paused") { synth.resume(); setStatus("playing"); return; }
    const src = text ?? (targetId ? document.getElementById(targetId)?.innerText ?? "" : "");
    chunks.current = speechChunks(src);
    if (!chunks.current.length) return;
    speakFrom(0, speed);
  }
  function pause() { window.speechSynthesis.pause(); setStatus("paused"); }
  function stop() { runId.current++; window.speechSynthesis.cancel(); setStatus("idle"); at.current = 0; }
  function cycleSpeed() {
    const i = SPEEDS.indexOf(speed as (typeof SPEEDS)[number]);
    const s = SPEEDS[(i + 1) % SPEEDS.length];
    setSpeed(s);
    if (status === "playing") speakFrom(at.current, s);
  }

  if (!supported) {
    return compact ? null : <p className="text-[14px] text-muted">Listening isn&apos;t available in this browser.</p>;
  }
  const btn = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] border-[1.5px] font-semibold transition-colors";
  if (compact) {
    return (
      <>
        <button type="button" onClick={status === "playing" ? pause : play} aria-label={status === "playing" ? "Pause reading" : status === "paused" ? "Keep reading aloud" : "Listen to this answer"}
          title={status === "playing" ? "Pause" : "Listen"} className={cx("grid h-11 w-11 place-items-center rounded-[10px] hover:bg-soft hover:text-ink", status !== "idle" && "text-teal", className)}>
          <Icon name={status === "playing" ? "pause" : "speaker"} />
        </button>
        {status !== "idle" && (
          <>
            <button type="button" onClick={cycleSpeed} aria-label={`Reading speed ${speed} times. Change speed`} className="h-11 min-w-11 rounded-[10px] px-2 text-[14px] font-semibold hover:bg-soft hover:text-ink">{speed}×</button>
            <button type="button" onClick={stop} aria-label="Stop reading" className="grid h-11 w-11 place-items-center rounded-[10px] hover:bg-soft hover:text-ink"><Icon name="stop" /></button>
          </>
        )}
      </>
    );
  }
  return (
    <div role="group" aria-label="Read aloud" className={cx("flex flex-wrap items-center gap-2", className)}>
      <button type="button" onClick={status === "playing" ? pause : play}
        className={cx(btn, "px-4", status === "idle" ? "border-line bg-card text-ink hover:bg-soft" : "border-teal bg-teal-soft text-teal-dark")}>
        <Icon name={status === "playing" ? "pause" : status === "paused" ? "play" : "speaker"} />
        {status === "playing" ? "Pause" : status === "paused" ? "Keep listening" : label}
      </button>
      {status !== "idle" && (
        <>
          <button type="button" onClick={cycleSpeed} aria-label={`Speed ${speed} times. Change speed`} className={cx(btn, "border-line bg-card px-3 text-ink hover:bg-soft")}>{speed}×</button>
          <button type="button" onClick={stop} className={cx(btn, "border-line bg-card px-3 text-ink hover:bg-soft")}><Icon name="stop" />Stop</button>
        </>
      )}
      <span className="sr-only" aria-live="polite">{status === "playing" ? "Reading aloud." : status === "paused" ? "Paused." : ""}</span>
    </div>
  );
}
