"use client";
import { useEffect } from "react";
import posthog from "posthog-js";
import { dayNumber } from "../domain/day-number";
import { returnVisit } from "../domain/return-visit";
import { ANALYTICS_START_MS, track } from "./track";

const MEMORY = "hg-visit-days";

// Counts a member coming back on a later day. Nothing about who they are is sent, only how many days it has been.
export function ReturnVisit() {
  useEffect(() => {
    const t = setTimeout(() => {
      if (!posthog.__loaded) return;
      try {
        const v = returnVisit(localStorage.getItem(MEMORY), dayNumber(Date.now()));
        localStorage.setItem(MEMORY, v.memory);
        if (v.daysSinceFirst !== null) track("member_return", { days_since_first: v.daysSinceFirst });
      } catch { /* storage blocked: not counted */ }
    }, ANALYTICS_START_MS);
    return () => clearTimeout(t);
  }, []);
  return null;
}
