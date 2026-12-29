"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { analyticsChoice, answerCanBeKept, browserSaysNo, onAnalyticsChoice, saveAnalyticsChoice } from "@core/privacy/analytics-choice";

type Shown = "wait" | "browser" | "forgets" | "on" | "off";
const shown = (): Shown => (browserSaysNo() ? "browser" : !answerCanBeKept() ? "forgets" : analyticsChoice() === "off" ? "off" : "on");
const WORDS: Record<Shown, string> = {
  wait: "",
  browser: "Your browser asks sites not to track you, so this stays off.",
  forgets: "Your browser won't remember this choice, so usage tracking stays off here.",
  on: "Usage tracking is on in this browser.",
  off: "Usage tracking is off in this browser.",
};

// Settings > Privacy choices. The same answer the cookie notice saves, so there is one choice, not two. It counts the
// moment the box is tapped; nothing to save. Until the browser has been asked the box is off and can't be tapped.
export function UsageChoice() {
  const now = useSyncExternalStore<Shown>(onAnalyticsChoice, shown, () => "wait");
  return (
    <div className="grid gap-3">
      <label className="flex min-h-11 items-start gap-3">
        <input type="checkbox" checked={now === "on"} disabled={now !== "on" && now !== "off"} className="mt-1 h-5 w-5 shrink-0 accent-teal"
          onChange={(e) => saveAnalyticsChoice(e.target.checked ? "on" : "off")} />
        <span>
          <span className="block font-semibold">Let HorseGPT count which features I use</span>
          <span className="block text-muted">We use a service called PostHog to see which screens and buttons get used, so we know what to fix. Turn this off and it stops right away, and its cookie is removed.</span>
        </span>
      </label>
      <p role="status">{WORDS[now]}</p>
      <p className="text-[15px] text-muted">
        <span>Each browser you use keeps its own choice.</span> <span>Error reports are separate: we still get one when something breaks, whatever you pick here.</span> <Link href="/legal/cookies">Cookie Policy</Link>
      </p>
    </div>
  );
}
