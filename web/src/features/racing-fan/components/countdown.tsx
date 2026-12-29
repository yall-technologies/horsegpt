"use client";
import { useEffect, useState } from "react";
import { TICK_MS } from "../config/limits";
import { leftWords } from "../domain/race";

/** How long picks stay open. `end` is null when the race has no post time. */
export function Countdown({ end, open, now }: { end: number | null; open: boolean; now: number }) {
  const [time, setTime] = useState(now);
  useEffect(() => {
    const t = setInterval(() => setTime(Date.now()), TICK_MS);
    return () => clearInterval(t);
  }, []);
  const words = !open || (end !== null && time >= end) ? "Picks are closed"
    : end === null ? "No post time yet: picks stay open until the race day ends." : `Picks close in ${leftWords(end, time)}`;
  return <p className="font-semibold num" suppressHydrationWarning>{words}</p>;
}
