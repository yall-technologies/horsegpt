"use client";
import { useEffect } from "react";
import { timeAction } from "../actions/time-action";

// Sends a tick every minute while this screen is open and in view, so a linked parent can see time in Messages by
// kind. Nothing is kept for members without a linked parent (the database decides).
const TICK_MS = 60_000;
const MS_PER_SECOND = 1000;

export function TimeTracker({ kind }: { kind: "chats" | "groups" | "calls" }) {
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") void timeAction(kind, TICK_MS / MS_PER_SECOND); }, TICK_MS);
    return () => clearInterval(t);
  }, [kind]);
  return null;
}
