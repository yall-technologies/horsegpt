"use client";
import { useEffect, useEffectEvent } from "react";
import { catchUp } from "./catch-up";

/** Runs the check every few seconds while the screen is open, and right away when the signal or the screen comes back. */
export function useCatchUp(check: () => unknown, seconds: number): void {
  const run = useEffectEvent(check);
  useEffect(() => catchUp(() => run(), seconds), [seconds]);
}
